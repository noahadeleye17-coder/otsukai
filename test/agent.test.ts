import { test } from "node:test";
import assert from "node:assert/strict";
import type { GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import { runErrand, type Model } from "../src/agent.js";
import { Guard, toAtomic } from "../src/guard.js";
import { FakePayer } from "../src/payer.js";

type Turn = { parts: unknown[]; finishReason?: string };

/** A scripted stand-in for Gemini: returns the given turns in order and records each request. */
function scriptedModel(turns: Turn[]) {
  const requests: GenerateContentParameters[] = [];
  const model: Model = {
    generateContent: async (params) => {
      requests.push(structuredClone(params));
      const next = turns.shift();
      if (!next) throw new Error("script ran out of turns");
      return {
        candidates: [{ content: { role: "model", parts: next.parts }, finishReason: next.finishReason ?? "STOP" }],
      } as unknown as GenerateContentResponse;
    },
  };
  return { model, requests };
}

const call = (id: string, name: string, args: unknown) => ({ functionCall: { id, name, args } });
const lastParts = (req: GenerateContentParameters) => (req.contents as any[]).at(-1).parts;
const fixedQuote = async () => ({ atomic: toAtomic(0.005), usd: 0.005 });

test("runs one paid call per turn, reports the budget back, and returns the delivered report", async () => {
  const { model, requests } = scriptedModel([
    { parts: [call("c1", "reddit_search", { query: "kuda vs opay", time_range: "year" })] },
    { parts: [call("c2", "deliver_report", { answer: "Kuda for savings.", sources: [{ title: "r/Nigeria", url: "https://www.reddit.com/comments/abc" }] })] },
  ]);
  const payer = new FakePayer(() => ({ items: ["post"] }));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote });

  const result = await runErrand("Kuda or OPay?", guard, model);

  assert.equal(result.stoppedBecause, "delivered");
  assert.equal(result.answer, "Kuda for savings.");
  assert.equal(payer.calls.length, 1);
  const declared = (requests[0].config!.tools as any[])[0].functionDeclarations.map((d: any) => d.name);
  assert.deepEqual(declared, ["reddit_search", "deliver_report"]);
  assert.equal((requests[0].config as any).automaticFunctionCalling.disable, true);
  // The second request carries the function response, with what was spent and what is left.
  const response = lastParts(requests[1])[0].functionResponse;
  assert.equal(response.id, "c1");
  assert.match(response.response.output, /Spent \$0\.0050 of \$0\.020; \$0\.0150 left/);
});

test("when Gemini asks for several calls at once, only the first is paid", async () => {
  const { model, requests } = scriptedModel([
    {
      parts: [
        call("c1", "reddit_search", { query: "a", time_range: "all" }),
        call("c2", "reddit_search", { query: "b", time_range: "all" }),
      ],
    },
    { parts: [call("c3", "deliver_report", { answer: "done", sources: [] })] },
  ]);
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote });

  await runErrand("q", guard, model);

  assert.equal(payer.calls.length, 1);
  const responses = lastParts(requests[1]);
  assert.equal(responses.length, 2); // every call is answered
  assert.match(responses[1].functionResponse.response.output, /Not run: one paid call per turn/);
});

test("keeps the model's turn exactly as it came, thought signatures included", async () => {
  const signed = { ...call("c1", "reddit_search", { query: "a", time_range: "all" }), thoughtSignature: "sig-123" };
  const { model, requests } = scriptedModel([
    { parts: [signed] },
    { parts: [call("c2", "deliver_report", { answer: "done", sources: [] })] },
  ]);
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer: new FakePayer(() => ({})), quote: fixedQuote });

  await runErrand("q", guard, model);

  const modelTurn = (requests[1].contents as any[]).at(-2);
  assert.equal(modelTurn.role, "model");
  assert.equal(modelTurn.parts[0].thoughtSignature, "sig-123");
});

test("a refused call goes back to the agent as a result, not a crash", async () => {
  const { model, requests } = scriptedModel([
    { parts: [call("c1", "x_search", { query: "anything" })] },
    { parts: [{ text: "Could not buy what I needed." }] },
  ]);
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote });

  const result = await runErrand("q", guard, model);

  assert.equal(payer.calls.length, 0);
  assert.match(lastParts(requests[1])[0].functionResponse.response.output, /not on this errand's list/);
  assert.equal(result.answer, "Could not buy what I needed.");
});

test("never pays on a call cut off at the token limit", async () => {
  const { model } = scriptedModel([{ parts: [call("c1", "reddit_search", { query: "kud" })], finishReason: "MAX_TOKENS" }]);
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote });
  const result = await runErrand("q", guard, model);
  assert.equal(result.stoppedBecause, "max_tokens");
  assert.equal(payer.calls.length, 0);
});

test("a safety block ends the errand cleanly", async () => {
  const { model } = scriptedModel([{ parts: [], finishReason: "SAFETY" }]);
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer: new FakePayer(() => ({})) });
  const result = await runErrand("q", guard, model);
  assert.equal(result.stoppedBecause, "refusal");
});
