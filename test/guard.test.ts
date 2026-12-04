import { test } from "node:test";
import assert from "node:assert/strict";
import { Guard, priceFrom402, toAtomic, type QuoteFn } from "../src/guard.js";
import { FakePayer } from "../src/payer.js";

// The real PAYMENT-REQUIRED header buy returned for reddit.posts.search on Dec 4 (USDC, USD₮, USA₮, Sepolia USDC).
const REAL_HEADER =
  "eyJ4NDAyVmVyc2lvbiI6MiwiZXJyb3IiOiIiLCJyZXNvdXJjZSI6eyJ1cmwiOiJodHRwczovL2dhdGV3YXkudXNlYnV5LmFpL3YxL3NvY2lhbC9yZWRkaXQvcG9zdHMvc2VhcmNoIiwiZGVzY3JpcHRpb24iOiJTZWFyY2ggUmVkZGl0IHRocm91Z2ggYnV5LWdhdGV3YXkiLCJtaW1lVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24ifSwiYWNjZXB0cyI6W3sic2NoZW1lIjoiZXhhY3QiLCJuZXR3b3JrIjoiZWlwMTU1OjQyMjIwIiwiYW1vdW50IjoiNTAwMCIsImFzc2V0IjoiMHhjZWJBOTMwMGYyYjk0ODcxMGQyNjUzZEQ3QjA3ZjMzQThCMzIxMThDIiwicGF5VG8iOiIweDIwZmFBY2E1Rjk4MEUyOTYzOUEwRkNDNmRjQTY5ODhFMThlZDMzM0IiLCJtYXhUaW1lb3V0U2Vjb25kcyI6MzAwLCJleHRyYSI6eyJuYW1lIjoiVVNEQyIsInZlcnNpb24iOiIyIiwiZ2F0ZXdheSI6eyJjYXBhYmlsaXR5IjoicmVkZGl0LnBvc3RzLnNlYXJjaCIsInByb3ZpZGVyIjoidGlraHViIiwicHJpY2luZ01vZGVsIjoicGVyX2NhbGwifX19LHsic2NoZW1lIjoiZXhhY3QiLCJuZXR3b3JrIjoiZWlwMTU1OjQyMjIwIiwiYW1vdW50IjoiNTAwMCIsImFzc2V0IjoiMHg0ODA2NWZiQkUyNWY3MUM5MjgyZGRmNWUxY0Q2RDZBODg3NDgzRDVlIiwicGF5VG8iOiIweDIwZmFBY2E1Rjk4MEUyOTYzOUEwRkNDNmRjQTY5ODhFMThlZDMzM0IiLCJtYXhUaW1lb3V0U2Vjb25kcyI6MzAwLCJleHRyYSI6eyJuYW1lIjoiVGV0aGVyIFVTRCIsInZlcnNpb24iOiIxIiwiZ2F0ZXdheSI6eyJjYXBhYmlsaXR5IjoicmVkZGl0LnBvc3RzLnNlYXJjaCIsInByb3ZpZGVyIjoidGlraHViIiwicHJpY2luZ01vZGVsIjoicGVyX2NhbGwifX19XX0=";

const fixedQuote = (usd: number): QuoteFn => async () => ({ atomic: toAtomic(usd), usd });

test("reads the USD₮ price on Celo from a real buy 402 header", () => {
  const quote = priceFrom402(new Headers({ "payment-required": REAL_HEADER }), "{}");
  assert.deepEqual(quote, { atomic: 5000n, usd: 0.005 });
});

test("finds no price when USD₮ on Celo is not offered", () => {
  const body = JSON.stringify({ accepts: [{ network: "eip155:8453", asset: "0xabc", amount: "5000" }] });
  assert.equal(priceFrom402(new Headers(), body), undefined);
});

test("pays allowed calls and keeps a receipt for each", async () => {
  const payer = new FakePayer(() => ({ items: [1] }));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.005) });
  const r = await guard.call("reddit_search", { query: "kuda bank", time_range: "year" });
  assert.equal(r.ok, true);
  assert.equal(guard.spentUsd, 0.005);
  assert.equal(guard.receipts[0].status, "paid");
  assert.equal(guard.receipts[0].txHash, "0xfake1");
});

test("refuses a route that is not on the errand's list, without paying", async () => {
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.005) });
  const r = await guard.call("x_search", { query: "anything" });
  assert.equal(r.ok, false);
  assert.equal(payer.calls.length, 0);
  assert.equal(guard.receipts[0].status, "refused");
});

test("refuses the call that would pass the cap, and the money stays put", async () => {
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.012, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.005) });
  assert.equal((await guard.call("reddit_search", { query: "a", time_range: "all" })).ok, true);
  assert.equal((await guard.call("reddit_search", { query: "b", time_range: "all" })).ok, true);
  const third = await guard.call("reddit_search", { query: "c", time_range: "all" });
  assert.equal(third.ok, false);
  assert.match(third.ok ? "" : third.reason, /would pass the cap/);
  assert.equal(payer.calls.length, 2);
  assert.equal(guard.spentUsd, 0.01);
});

test("refuses a call priced over the per-call limit", async () => {
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.1, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.05) });
  assert.equal((await guard.call("reddit_search", { query: "a", time_range: "all" })).ok, false);
  assert.equal(payer.calls.length, 0);
});

test("refuses when the service gives no price", async () => {
  const payer = new FakePayer(() => ({}));
  const guard = new Guard({ capUsd: 0.1, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: async () => undefined });
  assert.equal((await guard.call("reddit_search", { query: "a", time_range: "all" })).ok, false);
  assert.equal(payer.calls.length, 0);
});

test("counts money as spent when the payer throws, since it may have settled", async () => {
  const payer = { name: "throws", pay: async () => { throw new Error("socket hang up"); } };
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.005) });
  assert.equal((await guard.call("reddit_search", { query: "a", time_range: "all" })).ok, false);
  assert.equal(guard.spentUsd, 0.005);
});

test("counts money as spent when a payment settled but the service then failed", async () => {
  const payer = { name: "flaky", pay: async () => ({ status: 502, body: "bad gateway", txHash: "0xabc" }) };
  const guard = new Guard({ capUsd: 0.02, maxPerCallUsd: 0.01, allowed: ["reddit_search"], payer, quote: fixedQuote(0.005) });
  const r = await guard.call("reddit_search", { query: "a", time_range: "all" });
  assert.equal(r.ok, false);
  assert.equal(guard.spentUsd, 0.005);
  assert.equal(guard.receipts[0].status, "failed");
});
