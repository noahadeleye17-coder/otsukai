// The errand runner: Gemini plans the errand and buys one paid call at a time through the guard,
// then delivers the answer with its sources. We host the loop because the paid tools must run
// where the wallet's session key is.
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type GenerateContentParameters,
  type GenerateContentResponse,
  type Part,
} from "@google/genai";
import type { Guard } from "./guard.js";
import { ROUTES, type RouteId } from "./routes.js";

export type Source = { title: string; url: string };
export type Delivery = { answer: string; sources: Source[] };
export type ErrandResult = Delivery & { turns: number; stoppedBecause: string };

/** The one Gemini call the loop needs; tests pass a scripted stand-in. */
export type Model = { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };

export const MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
const MAX_TURNS = 14;
// Service answers can be long; the agent gets the first part of each and is told when it was cut.
const MAX_RESULT_CHARS = 9_000;
const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

const SYSTEM = `You are Otsukai, an errand runner. A person sent you on a research errand with a small allowance.
You buy searches from paid services one at a time. Each call costs real money from their allowance.

How to run the errand:
- Plan briefly, then make the fewest calls that answer the question well. Three to five calls is typical.
- Make one function call per turn, then wait for its result before deciding the next.
- Before each call, think about whether its answer is worth the price. Never repeat a call you already made.
- Every result tells you what you spent and what is left. When money is short, stop buying and answer with what you have.
- If a call is refused, read the reason and adapt; do not retry the same call.
- Base the answer only on what the paid calls returned. Say plainly when the evidence is thin or mixed.

When you are done, call deliver_report exactly once with:
- answer: a short, direct answer in plain English for a non-expert (Markdown allowed, under 250 words), then the key evidence.
- sources: the specific posts and videos you relied on, with links built from the ids in the results
  (Reddit: https://www.reddit.com/comments/<id without t3_>, X: https://x.com/i/status/<id>, YouTube: https://www.youtube.com/watch?v=<id>).`;

const deliverTool: FunctionDeclaration = {
  name: "deliver_report",
  description: "Hand the finished answer and its sources back to the person. Call once, at the end.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      answer: { type: "string", description: "The answer, in plain English" },
      sources: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, url: { type: "string" } },
          required: ["title", "url"],
        },
      },
    },
    required: ["answer", "sources"],
  },
};

function routeTools(allowed: readonly RouteId[]): FunctionDeclaration[] {
  return allowed.map((id) => ({
    name: id,
    description: `${ROUTES[id].description} Costs about $${ROUTES[id].listedUsd}.`,
    parametersJsonSchema: ROUTES[id].input,
  }));
}

export function geminiModel(): Model {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env");
  // A stuck request fails after 90 s instead of hanging the errand (and its live session key).
  return new GoogleGenAI({ apiKey, httpOptions: { timeout: 90_000 } }).models;
}

export async function runErrand(question: string, guard: Guard, model: Model = geminiModel()): Promise<ErrandResult> {
  const tools = [{ functionDeclarations: [...routeTools(guard.allowed), deliverTool] }];
  const contents: Content[] = [
    {
      role: "user",
      parts: [{ text: `Errand: ${question}\n\nAllowance: $${guard.capUsd.toFixed(3)} in USD₮. Services you may buy: ${guard.allowed.join(", ")}.` }],
    },
  ];

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    const response = await model.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: SYSTEM,
        tools,
        // VALIDATED: every function call Gemini makes must match its declared schema.
        toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.VALIDATED } },
        // We run the tools ourselves: each one spends money through the guard.
        automaticFunctionCalling: { disable: true },
        maxOutputTokens: 8192,
      },
    });

    const candidate = response.candidates?.[0];
    const finish = String(candidate?.finishReason ?? "");
    if (response.promptFeedback?.blockReason || BLOCKED.has(finish)) {
      return { answer: "The model declined this errand.", sources: [], turns: turn, stoppedBecause: "refusal" };
    }
    // A reply cut off at the token limit may carry a half-written call: never pay on one.
    if (finish === "MAX_TOKENS") {
      return { answer: "The errand stopped: the model's reply was cut off.", sources: [], turns: turn, stoppedBecause: "max_tokens" };
    }

    const parts: Part[] = candidate?.content?.parts ?? [];
    // Send the model's turn back exactly as it came: its thought signatures must be kept.
    contents.push({ role: "model", parts });

    const calls = parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
    if (calls.length === 0) {
      const text = parts.flatMap((p) => (p.text && !p.thought ? [p.text] : [])).join("\n").trim();
      return { answer: text || "No answer was produced.", sources: [], turns: turn, stoppedBecause: finish || "STOP" };
    }

    const delivery = calls.find((c) => c.name === "deliver_report");
    if (delivery) {
      const input = (delivery.args ?? {}) as Partial<Delivery>;
      return { answer: input.answer ?? "", sources: input.sources ?? [], turns: turn, stoppedBecause: "delivered" };
    }

    // Gemini can ask for several calls at once. Only the first is bought; the rest are answered
    // as "not run" so the model asks again, one at a time. Every call gets a response, as the API requires.
    const responses: Part[] = [];
    for (const [i, call] of calls.entries()) {
      let output: string;
      if (i > 0) {
        output = "Not run: one paid call per turn. Ask again if you still need it.";
      } else {
        const result = await guard.call(call.name as RouteId, (call.args ?? {}) as Record<string, string>);
        const budget = `Spent $${guard.spentUsd.toFixed(4)} of $${guard.capUsd.toFixed(3)}; $${guard.leftUsd.toFixed(4)} left.`;
        log(`  turn ${turn}: ${call.name} ${JSON.stringify(call.args)} -> ${result.ok ? "bought" : `refused (${result.reason})`}. ${budget}`);
        output = result.ok ? `${clip(result.body)}\n\n${budget}` : `Not bought: ${result.reason}. ${budget}`;
      }
      responses.push({ functionResponse: { id: call.id, name: call.name, response: { output } } });
    }
    contents.push({ role: "user", parts: responses });
  }

  return { answer: "The errand ran out of turns before an answer was delivered.", sources: [], turns: MAX_TURNS, stoppedBecause: "max_turns" };
}

// Progress lines for the person watching a run; quiet under `node --test`.
const log = (line: string) => {
  if (!process.env.NODE_TEST_CONTEXT) console.log(line);
};

function clip(body: string): string {
  if (body.length <= MAX_RESULT_CHARS) return body;
  return `${body.slice(0, MAX_RESULT_CHARS)}\n[cut: ${body.length - MAX_RESULT_CHARS} more characters not shown]`;
}
