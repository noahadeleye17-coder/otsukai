import { test } from "node:test";
import assert from "node:assert/strict";
import type Anthropic from "@anthropic-ai/sdk";
import { runErrand } from "../src/agent.js";
import { Guard, toAtomic } from "../src/guard.js";
import { FakePayer } from "../src/payer.js";

type Turn = { content: unknown[]; stop_reason?: string };

/** A scripted stand-in for the Claude client: returns the given turns in order and records each request. */
function scriptedClient(turns: Turn[]) {
  const requests: any[] = [];
  const client = {
    beta: {
      messages: {
        create: async (req: any) => {
          requests.push(structuredClone(req));
          const next = turns.shift();
          if (!next) throw new Error("script ran out of turns");
          return { stop_reason: "tool_use", ...next };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, requests };
}

const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });

test("runs one paid call per turn, reports the budget back, and returns the delivered report", async () => {
  const { client, requests } = scriptedClient([
    { content: [toolUse("t1", "reddit_search", { query: "kuda vs opay", time_range: "year" })] },
    { content: [toolUse("t2", "deliver_report", { answer: "Kuda for savings.", sources: [{ title: "r/Nigeria", url: "https://www.reddit.com/comments/abc" }] })] },
  ]);
  const payer = new FakePayer(() => ({ items: ["post"] }));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: async () => ({ atomic: toAtomic(0.005), usd: 0.005 }) });

  const result = await runErrand("Kuda or OPay?", guard, client);

  assert.equal(result.stoppedBecause, "delivered");
  assert.equal(result.answer, "Kuda for savings.");
  assert.equal(payer.calls.length, 1);
  assert.equal(requests[0].tool_choice.disable_parallel_tool_use, true);
  assert.deepEqual(requests[0].tools.map((t: any) => t.name), ["reddit_search", "deliver_report"]);
  // The second request carries the tool result, with what was spent and what is left.
  const lastMessage = requests[1].messages.at(-1);
  assert.match(lastMessage.content[0].content, /Spent \$0\.0050 of \$0\.020; \$0\.0150 left/);
});

test("a refused call goes back to the agent as an error result, not a crash", async () => {
  const { client, requests } = scriptedClient([
    { content: [toolUse("t1", "x_search", { query: "anything" })] },
    { content: [{ type: "text", text: "Could not buy what I needed." }], stop_reason: "end_turn" },
  ]);
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: async () => ({ atomic: 5000n, usd: 0.005 }) });

  const result = await runErrand("q", guard, client);

  assert.equal(payer.calls.length, 0);
  const toolResult = requests[1].messages.at(-1).content[0];
  assert.equal(toolResult.is_error, true);
  assert.match(toolResult.content, /not on this errand's list/);
  assert.equal(result.answer, "Could not buy what I needed.");
});

test("never pays on a tool call cut off at max_tokens", async () => {
  const { client } = scriptedClient([{ content: [toolUse("t1", "reddit_search", { query: "kud" })], stop_reason: "max_tokens" }]);
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: async () => ({ atomic: 5000n, usd: 0.005 }) });
  const result = await runErrand("q", guard, client);
  assert.equal(result.stoppedBecause, "max_tokens");
  assert.equal(payer.calls.length, 0);
});

test("a refusal from the model ends the errand cleanly", async () => {
  const { client } = scriptedClient([{ content: [], stop_reason: "refusal" }]);
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer: new FakePayer(() => ({})) });
  const result = await runErrand("q", guard, client);
  assert.equal(result.stoppedBecause, "refusal");
});
