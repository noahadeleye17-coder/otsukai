// Writes a sample report with made-up data to errands/sample/report.html, to check the page design.
//   npx tsx scripts/sample-report.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { renderReport } from "../src/report.js";

mkdirSync("errands/sample", { recursive: true });
writeFileSync(
  "errands/sample/report.html",
  renderReport({
    id: "sample",
    question: "What do Lagos students say about Kuda vs OPay for everyday spending?",
    requester: "Sample requester (made-up data)",
    createdAt: new Date().toISOString(),
    capUsd: 0.03,
    spentUsd: 0.01396,
    payer: "fake",
    wallet: "0xcd3a4f40B41b005B4ed7f555f87716a81375a751",
    session: { expiresAt: new Date(Date.now() + 3600_000).toISOString(), status: "revoked" },
    answer:
      "**SAMPLE DATA.** Students lean towards **OPay for daily transfers** and **Kuda for saving**.\n\n### What people say\n- OPay transfers rarely fail at peak times\n- Kuda's app is cleaner, but some report delayed reversals\n- Several threads warn about card fees on both",
    sources: [
      { title: "Sample: r/Nigeria thread on student banks", url: "https://www.reddit.com/r/Nigeria" },
      { title: "Sample: YouTube review comments", url: "https://www.youtube.com" },
    ],
    receipts: [
      { n: 1, route: "reddit_search", what: "kuda vs opay students · year", priceUsd: 0.005, status: "paid", txHash: "0x" + "1".repeat(64), at: new Date().toISOString() },
      { n: 2, route: "x_search", what: "kuda opay within_time:90d", priceUsd: 0.00396, status: "paid", txHash: "0x" + "2".repeat(64), at: new Date().toISOString() },
      { n: 3, route: "youtube_comments", what: "abcdefghijk", priceUsd: 0.005, status: "paid", txHash: "0x" + "3".repeat(64), at: new Date().toISOString() },
      { n: 4, route: "reddit_search", what: "kuda reversal", priceUsd: 0, status: "refused", reason: "price $0.005 would pass the cap: $0.0010 left", at: new Date().toISOString() },
    ],
    stoppedBecause: "delivered",
  }),
);
console.log("errands/sample/report.html");
