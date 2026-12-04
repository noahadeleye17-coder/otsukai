// Writes the errand's report: one self-contained HTML page the person can open or be sent.
// Everything that came from the model or a service is escaped before it goes into the page.
import type { Receipt } from "./guard.js";
import type { Source } from "./agent.js";
import { ROUTES } from "./routes.js";
import { addressUrl, txUrl } from "./chain.js";

export type ErrandRecord = {
  id: string;
  question: string;
  requester: string;
  createdAt: string;
  capUsd: number;
  spentUsd: number;
  payer: string;
  wallet?: string;
  session?: { grantTx?: string; revokeTx?: string; expiresAt: string; status: "live" | "revoked" | "not-granted" };
  answer: string;
  sources: Source[];
  receipts: Receipt[];
  stoppedBecause: string;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? esc(u) : "#");

const isRealTx = (h?: string) => !!h && /^0x[0-9a-fA-F]{64}$/.test(h);

/** A small Markdown subset: paragraphs, "- " lists, **bold**, *italic*, `code` and [links](https://...). */
export function renderMarkdown(md: string): string {
  const inline = (line: string) =>
    esc(line)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, text, url) => `<a href="${url}" rel="noopener" target="_blank">${text}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\s)\*([^*]+)\*/g, "$1<em>$2</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");

  const out: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map((i) => `<li>${i}</li>`).join("")}</ul>`);
    list = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    const item = line.match(/^[-*•]\s+(.*)$/) ?? line.match(/^\d+[.)]\s+(.*)$/);
    if (item) { list.push(inline(item[1])); continue; }
    flush();
    if (!line) continue;
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    out.push(heading ? `<h3>${inline(heading[1])}</h3>` : `<p>${inline(line)}</p>`);
  }
  flush();
  return out.join("\n");
}

const money = (usd: number) => `$${usd.toFixed(4)}`;

export function renderReport(e: ErrandRecord): string {
  const change = Math.max(0, e.capUsd - e.spentUsd);
  const paid = e.receipts.filter((r) => r.status === "paid").length;

  const receiptRows = e.receipts
    .map((r) => {
      const tx = isRealTx(r.txHash)
        ? `<a href="${txUrl(r.txHash!)}" target="_blank" rel="noopener">${esc(r.txHash!.slice(0, 10))}…</a>`
        : r.txHash ? esc(r.txHash) : "—";
      const label = ROUTES[r.route]?.label ?? r.route;
      return `<tr class="${r.status}">
        <td>${r.n}</td>
        <td><strong>${esc(label)}</strong><br><span class="muted">${esc(r.what)}</span>${r.reason ? `<br><span class="reason">${esc(r.reason)}</span>` : ""}</td>
        <td>${r.status}</td>
        <td class="num">${r.status === "refused" ? "—" : money(r.priceUsd)}</td>
        <td class="tx">${tx}</td>
      </tr>`;
    })
    .join("\n");

  const sources = e.sources.length
    ? `<ol class="sources">${e.sources.map((s) => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join("")}</ol>`
    : `<p class="muted">No sources were listed.</p>`;

  const s = e.session;
  const sessionBlock = s
    ? `<dl class="key">
        <dt>Status</dt><dd><span class="pill ${s.status}">${s.status === "revoked" ? "Revoked" : s.status === "live" ? "Live" : "Not granted"}</span></dd>
        <dt>Expires</dt><dd>${esc(new Date(s.expiresAt).toUTCString())}</dd>
        ${isRealTx(s.grantTx) ? `<dt>Granted in</dt><dd><a href="${txUrl(s.grantTx!)}" target="_blank" rel="noopener">${esc(s.grantTx!.slice(0, 18))}…</a></dd>` : ""}
        ${isRealTx(s.revokeTx) ? `<dt>Revoked in</dt><dd><a href="${txUrl(s.revokeTx!)}" target="_blank" rel="noopener">${esc(s.revokeTx!.slice(0, 18))}…</a></dd>` : ""}
        ${e.wallet ? `<dt>Wallet</dt><dd><a href="${addressUrl(e.wallet)}" target="_blank" rel="noopener">${esc(e.wallet)}</a></dd>` : ""}
      </dl>`
    : `<p class="muted">Test run: no wallet, no session key, nothing on chain.</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Otsukai · ${esc(e.question.slice(0, 60))}</title>
<style>
  :root { --ink:#1d1b18; --paper:#fbf7ef; --line:#e4dccb; --muted:#7a7263; --accent:#c2410c; --ok:#15803d; --warn:#b45309; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--paper); color:var(--ink); font:16px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width:760px; margin:0 auto; padding:40px 20px 80px; }
  header .brand { font-size:13px; letter-spacing:.12em; text-transform:uppercase; color:var(--muted); }
  header .brand b { color:var(--accent); font-weight:700; }
  h1 { font-size:26px; line-height:1.25; margin:10px 0 6px; }
  .for { color:var(--muted); margin:0 0 28px; }
  section { margin-top:32px; }
  h2 { font-size:13px; letter-spacing:.12em; text-transform:uppercase; color:var(--muted); border-bottom:1px solid var(--line); padding-bottom:6px; }
  .answer { background:#fff; border:1px solid var(--line); border-radius:10px; padding:4px 22px; }
  .answer h3 { font-size:17px; margin:18px 0 4px; }
  .purse { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
  .purse div { background:#fff; border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .purse span { display:block; font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.08em; }
  .purse strong { font-size:22px; font-variant-numeric:tabular-nums; }
  .purse .change strong { color:var(--ok); }
  table { width:100%; border-collapse:collapse; font-size:14px; background:#fff; border:1px dashed var(--line); }
  th, td { text-align:left; padding:9px 10px; border-bottom:1px dashed var(--line); vertical-align:top; }
  th { font-size:12px; color:var(--muted); font-weight:600; }
  td.num { font-variant-numeric:tabular-nums; white-space:nowrap; }
  td.tx { font-family:ui-monospace, monospace; font-size:12px; }
  tr.refused td, tr.failed td { color:var(--muted); }
  .reason { color:var(--warn); font-size:13px; }
  .muted { color:var(--muted); }
  .sources li { margin:4px 0; }
  dl.key { display:grid; grid-template-columns:120px 1fr; gap:6px 12px; margin:0; }
  dt { color:var(--muted); }
  dd { margin:0; word-break:break-all; }
  .pill { padding:2px 10px; border-radius:99px; font-size:13px; font-weight:600; }
  .pill.revoked { background:#dcfce7; color:var(--ok); }
  .pill.live { background:#fef3c7; color:var(--warn); }
  .pill.not-granted { background:#eee; color:var(--muted); }
  a { color:var(--accent); }
  footer { margin-top:48px; font-size:13px; color:var(--muted); }
  @media (max-width:560px) { .purse { grid-template-columns:1fr; } h1 { font-size:22px; } }
</style>
</head>
<body>
<main>
  <header>
    <div class="brand"><b>Otsukai</b> おつかい · errand ${esc(e.id)}</div>
    <h1>${esc(e.question)}</h1>
    <p class="for">For ${esc(e.requester)} · ${esc(new Date(e.createdAt).toUTCString())}</p>
  </header>

  <section>
    <h2>The answer</h2>
    <div class="answer">${renderMarkdown(e.answer)}</div>
  </section>

  <section>
    <h2>Pocket money</h2>
    <div class="purse">
      <div><span>Allowance</span><strong>${money(e.capUsd)}</strong></div>
      <div><span>Spent on ${paid} call${paid === 1 ? "" : "s"}</span><strong>${money(e.spentUsd)}</strong></div>
      <div class="change"><span>Change</span><strong>${money(change)}</strong></div>
    </div>
  </section>

  <section>
    <h2>Receipts</h2>
    <table>
      <thead><tr><th>#</th><th>What it bought</th><th>Status</th><th>Price</th><th>Tx</th></tr></thead>
      <tbody>${receiptRows || `<tr><td colspan="5" class="muted">Nothing was bought.</td></tr>`}</tbody>
    </table>
    <p class="muted">Prices in USD₮ on Celo, paid over x402 to services on <a href="https://usebuy.ai" target="_blank" rel="noopener">buy</a>.</p>
  </section>

  <section>
    <h2>Sources</h2>
    ${sources}
  </section>

  <section>
    <h2>The session key</h2>
    ${sessionBlock}
  </section>

  <footer>Otsukai sent an AI agent on this errand with a capped, expiring session key on an <a href="https://altana.network" target="_blank" rel="noopener">Altana</a> wallet. Answers come from public posts and can be wrong; check the sources.</footer>
</main>
</body>
</html>
`;
}
