import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown, renderReport, type ErrandRecord } from "../src/report.js";

const base: ErrandRecord = {
  id: "2026-12-04-abc123",
  question: "Kuda or OPay for a student?",
  requester: "Ada, UNILAG",
  createdAt: "2026-12-04T12:00:00.000Z",
  capUsd: 0.03,
  spentUsd: 0.01,
  payer: "fake",
  answer: "**Kuda** for savings.\n- low fees\n- good app",
  sources: [{ title: "r/Nigeria thread", url: "https://www.reddit.com/comments/abc" }],
  receipts: [
    { n: 1, route: "reddit_search", what: "kuda vs opay · year", priceUsd: 0.005, status: "paid", txHash: "0x" + "a".repeat(64), at: "2026-12-04T12:00:01.000Z" },
    { n: 2, route: "x_search", what: "kuda", priceUsd: 0, status: "refused", reason: "x_search is not on this errand's list", at: "2026-12-04T12:00:02.000Z" },
  ],
  stoppedBecause: "delivered",
};

test("escapes HTML that came from the model or a service", () => {
  const html = renderReport({
    ...base,
    question: "<script>alert(1)</script>",
    answer: "<img src=x onerror=alert(1)>",
    sources: [{ title: "<b>x</b>", url: "javascript:alert(1)" }],
  });
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes('href="javascript:'));
});

test("shows the change, the paid receipt with a celoscan link, and the refusal reason", () => {
  const html = renderReport(base);
  assert.match(html, /\$0\.0200/); // change: 0.03 - 0.01
  assert.match(html, /celoscan\.io\/tx\/0xaaaa/);
  assert.match(html, /not on this errand&#39;s list/);
  assert.match(html, /Test run: no wallet/);
});

test("renders the small Markdown subset", () => {
  const html = renderMarkdown("**bold** and [link](https://example.com)\n- one\n- two");
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<a href="https:\/\/example\.com"/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
});
