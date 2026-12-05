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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">
<style>
  :root { --bg:#0d0d0f; --card:#111113; --card2:#141416; --ink:#fafafa; --muted:#b0b0b0; --dim:#77777d;
          --line:rgba(255,255,255,.08); --line2:rgba(255,255,255,.14); --accent:#21d2ed; --ok:#4ade80; --warn:#fbbf24; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.6 Onest, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing:-.01em; -webkit-font-smoothing:antialiased; }
  body::before { content:""; position:fixed; inset:-20% -10% auto; height:520px; pointer-events:none; z-index:0;
                 background:radial-gradient(closest-side, rgba(33,210,237,.16), transparent 70%); }
  main { position:relative; z-index:1; max-width:780px; margin:0 auto; padding:56px 20px 96px; }
  header .brand { display:inline-flex; gap:8px; align-items:center; font-size:13px; color:var(--muted);
                  border:1px solid var(--line2); border-radius:100px; padding:5px 14px; background:rgba(255,255,255,.03); }
  header .brand b { color:var(--ink); font-weight:600; }
  header .brand::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--accent); box-shadow:0 0 10px var(--accent); }
  h1 { font-size:42px; line-height:1.1; font-weight:500; letter-spacing:-.04em; margin:22px 0 12px; }
  .for { color:var(--muted); margin:0 0 36px; }
  section { margin-top:40px; }
  h2 { font-size:13px; font-weight:500; letter-spacing:.08em; text-transform:uppercase; color:var(--dim); margin:0 0 14px; }
  .answer, .purse div, .tablewrap, .keywrap { background:linear-gradient(180deg, var(--card2), var(--card)); border:1px solid var(--line); border-radius:16px; }
  .answer { padding:6px 26px; color:#e7e7ea; }
  .answer strong { color:var(--ink); }
  .answer h3 { font-size:18px; font-weight:500; margin:20px 0 4px; }
  .purse { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
  .purse div { padding:16px 18px; }
  .purse span { display:block; font-size:12px; color:var(--dim); text-transform:uppercase; letter-spacing:.08em; margin-bottom:4px; }
  .purse strong { font-size:28px; font-weight:500; letter-spacing:-.03em; font-variant-numeric:tabular-nums; }
  .purse .change strong { color:var(--accent); }
  .bar { height:6px; margin-top:12px; border-radius:100px; background:rgba(255,255,255,.06); overflow:hidden; }
  .bar i { display:block; height:100%; border-radius:100px; background:linear-gradient(90deg, #0e7c8c, var(--accent)); }
  .tablewrap { overflow-x:auto; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th, td { text-align:left; padding:12px 14px; border-bottom:1px solid var(--line); vertical-align:top; }
  tbody tr:last-child td { border-bottom:0; }
  th { font-size:12px; color:var(--dim); font-weight:500; text-transform:uppercase; letter-spacing:.06em; }
  td.num { font-variant-numeric:tabular-nums; white-space:nowrap; }
  td.tx, dd.mono { font-family:"JetBrains Mono", ui-monospace, monospace; font-size:12px; }
  tr.refused td, tr.failed td { color:var(--dim); }
  .reason { color:var(--warn); font-size:13px; }
  .muted { color:var(--muted); }
  .note { color:var(--dim); font-size:13px; margin-top:10px; }
  .sources { padding-left:20px; }
  .sources li { margin:6px 0; }
  .keywrap { padding:16px 20px; }
  dl.key { display:grid; grid-template-columns:120px 1fr; gap:10px 12px; margin:0; }
  dt { color:var(--dim); }
  dd { margin:0; word-break:break-all; }
  .pill { padding:3px 12px; border-radius:100px; font-size:13px; font-weight:500; border:1px solid; }
  .pill.revoked { color:var(--ok); border-color:rgba(74,222,128,.35); background:rgba(74,222,128,.08); }
  .pill.live { color:var(--warn); border-color:rgba(251,191,36,.35); background:rgba(251,191,36,.08); }
  .pill.not-granted { color:var(--muted); border-color:var(--line2); }
  a { color:var(--accent); text-decoration:none; }
  a:hover { text-decoration:underline; }
  footer { margin-top:64px; padding-top:20px; border-top:1px solid var(--line); font-size:13px; color:var(--dim); }
  @media (max-width:560px) { .purse { grid-template-columns:1fr; } h1 { font-size:30px; } }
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
    <div class="bar" title="Share of the allowance spent"><i style="width:${Math.min(100, Math.max(0, (e.spentUsd / e.capUsd) * 100 || 0)).toFixed(1)}%"></i></div>
  </section>

  <section>
    <h2>Receipts</h2>
    <div class="tablewrap"><table>
      <thead><tr><th>#</th><th>What it bought</th><th>Status</th><th>Price</th><th>Tx</th></tr></thead>
      <tbody>${receiptRows || `<tr><td colspan="5" class="muted">Nothing was bought.</td></tr>`}</tbody>
    </table></div>
    <p class="note">Prices in USD₮ on Celo, paid over x402 to services on <a href="https://usebuy.ai" target="_blank" rel="noopener">buy</a>.</p>
  </section>

  <section>
    <h2>Sources</h2>
    ${sources}
  </section>

  <section>
    <h2>The session key</h2>
    <div class="keywrap">${sessionBlock}</div>
  </section>

  <footer>Otsukai sent an AI agent on this errand with a capped, expiring session key on an <a href="https://altana.network" target="_blank" rel="noopener">Altana</a> wallet. Answers come from public posts and can be wrong; check the sources.</footer>
</main>
</body>
</html>
`;
}
