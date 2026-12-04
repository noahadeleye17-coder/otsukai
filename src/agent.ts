// The errand runner: Claude plans the errand and buys one paid call at a time through the guard,
// then delivers the answer with its sources. We host the loop because the paid tools must run
// where the wallet's session key is.
import Anthropic from "@anthropic-ai/sdk";
import type { Guard } from "./guard.js";
import { ROUTES, type RouteId } from "./routes.js";

export type Source = { title: string; url: string };
export type Delivery = { answer: string; sources: Source[] };
export type ErrandResult = Delivery & { turns: number; stoppedBecause: string };

const MODEL = process.env.OTSUKAI_MODEL?.trim() || "claude-opus-5-5";
const MAX_TURNS = 14;
// Service answers can be long; the agent gets the first part of each and is told when it was cut.
const MAX_RESULT_CHARS = 9_000;

const SYSTEM = `You are Otsukai, an errand runner. A person sent you on a research errand with a small allowance.
You buy searches from paid services one at a time. Each call costs real money from their allowance.

How to run the errand:
- Plan briefly, then make the fewest calls that answer the question well. Three to five calls is typical.
- Before each call, think about whether its answer is worth the price. Never repeat a call you already made.
- Every tool result tells you what you spent and what is left. When money is short, stop buying and answer with what you have.
- If a call is refused, read the reason and adapt; do not retry the same call.
- Base the answer only on what the paid calls returned. Say plainly when the evidence is thin or mixed.

When you are done, call deliver_report exactly once with:
- answer: a short, direct answer in plain English for a non-expert (Markdown allowed, under 250 words), then the key evidence.
- sources: the specific posts and videos you relied on, with links built from the ids in the results
  (Reddit: https://www.reddit.com/comments/<id without t3_>, X: https://x.com/i/status/<id>, YouTube: https://www.youtube.com/watch?v=<id>).`;

const deliverTool: Anthropic.Beta.BetaTool = {
  name: "deliver_report",
  description: "Hand the finished answer and its sources back to the person. Call once, at the end.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      answer: { type: "string", description: "The answer, in plain English" },
      sources: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, url: { type: "string" } },
          required: ["title", "url"],
          additionalProperties: false,
        },
      },
    },
    required: ["answer", "sources"],
    additionalProperties: false,
  },
};

function routeTools(allowed: readonly RouteId[]): Anthropic.Beta.BetaTool[] {
  return allowed.map((id) => ({
    name: id,
    description: `${ROUTES[id].description} Costs about $${ROUTES[id].listedUsd}.`,
    strict: true,
    input_schema: ROUTES[id].input,
  }));
}

export async function runErrand(question: string, guard: Guard, client = new Anthropic()): Promise<ErrandResult> {
  const tools = [...routeTools(guard.allowed), deliverTool];
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `Errand: ${question}\n\nAllowance: $${guard.capUsd.toFixed(3)} in USD₮. Services you may buy: ${guard.allowed.join(", ")}.`,
    },
  ];

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium" },
      // If the model declines, the API reruns the turn on a fallback model it picks by category.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      tools,
      // One call per turn: the agent buys strictly one paid call at a time.
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
      messages,
    });

    if (response.stop_reason === "refusal") {
      return { answer: "The model declined this errand.", sources: [], turns: turn, stoppedBecause: "refusal" };
    }
    // A reply cut off at max_tokens may carry a half-written tool call: never pay on one.
    if (response.stop_reason === "max_tokens") {
      return { answer: "The errand stopped: the model's reply was cut off.", sources: [], turns: turn, stoppedBecause: "max_tokens" };
    }

    // Append the whole content (thinking blocks included) so the next turn sees exactly what was said.
    messages.push({ role: "assistant", content: response.content });

    const toolUse = response.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (!toolUse) {
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      return { answer: text || "No answer was produced.", sources: [], turns: turn, stoppedBecause: response.stop_reason ?? "end_turn" };
    }

    if (toolUse.name === "deliver_report") {
      const input = toolUse.input as Delivery;
      return { answer: input.answer, sources: input.sources ?? [], turns: turn, stoppedBecause: "delivered" };
    }

    const args = toolUse.input as Record<string, string>;
    const result = await guard.call(toolUse.name as RouteId, args);
    const budget = `Spent $${guard.spentUsd.toFixed(4)} of $${guard.capUsd.toFixed(3)}; $${guard.leftUsd.toFixed(4)} left.`;
    const content = result.ok
      ? `${clip(result.body)}\n\n${budget}`
      : `Not bought: ${result.reason}. ${budget}`;

    messages.push({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: toolUse.id, content, is_error: !result.ok }],
    });
  }

  return { answer: "The errand ran out of turns before an answer was delivered.", sources: [], turns: MAX_TURNS, stoppedBecause: "max_turns" };
}

function clip(body: string): string {
  if (body.length <= MAX_RESULT_CHARS) return body;
  return `${body.slice(0, MAX_RESULT_CHARS)}\n[cut: ${body.length - MAX_RESULT_CHARS} more characters not shown]`;
}
