// Run an errand end to end:
//
//   npm run errand -- "What do Lagos students say about Kuda vs OPay?" --for "Ada, UNILAG" --cap 0.03
//   npm run errand -- "..." --for "..." --payer fake      Gemini runs for real, payments are faked (no chain)
//   npm run errand -- revoke <errandId>                   revoke a session left live by a crashed run
//
// With the Altana payer: grant a session key for this errand (cap, allowlist, 1-hour expiry), let the
// agent buy calls through the guard, then revoke the key whatever happened, and write the report.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { deserializeSession, serializeSession, signerFromPrivateKey } from "@altananetwork/sdk";
import { generatePrivateKey } from "viem/accounts";
import type { Hex } from "viem";
import { runErrand } from "./agent.js";
import { adminSigner, altanaClient, errandSessionOptions } from "./altana.js";
import { CHAIN_ID } from "./config.js";
import { Guard, toAtomic } from "./guard.js";
import { AltanaSessionPayer, FakePayer, type Payer } from "./payer.js";
import { renderReport, type ErrandRecord } from "./report.js";
import { DEFAULT_ROUTES } from "./routes.js";

const SESSION_SECONDS = 60 * 60;
const MAX_CAP_USD = 0.1; // the whole faucet claim; a typo like --cap 3 is refused, not spent
const MAX_PER_CALL_USD = 0.01;

type Args = { question: string; requester: string; capUsd: number; payer: "altana" | "fake" };

function parseArgs(argv: string[]): Args {
  const flags: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) flags[argv[i].slice(2)] = argv[++i] ?? "";
    else rest.push(argv[i]);
  }
  const question = rest.join(" ").trim();
  if (!question) throw new Error('Usage: npm run errand -- "<question>" --for "<name, context>" [--cap 0.03] [--payer altana|fake]');
  if (!flags.for) throw new Error('Say who the errand is for: --for "Ada, UNILAG"');
  const capUsd = Number(flags.cap ?? "0.03");
  if (!(capUsd > 0 && capUsd <= MAX_CAP_USD)) throw new Error(`--cap must be between 0 and ${MAX_CAP_USD}`);
  const payer = (flags.payer ?? "altana") as Args["payer"];
  if (payer !== "altana" && payer !== "fake") throw new Error("--payer must be altana or fake");
  return { question, requester: flags.for, capUsd, payer };
}

const dirOf = (id: string) => `errands/${id}`;

function save(record: ErrandRecord) {
  const dir = dirOf(record.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/errand.json`, JSON.stringify(record, null, 2));
  writeFileSync(`${dir}/report.html`, renderReport(record));
}

/** Canned service answers for --payer fake, so the loop can be tried without spending anything. */
function fakeData(url: string, body: unknown) {
  return { note: "FAKE DATA for a test run, not a real service answer", url, request: body, items: [] };
}

async function revokeStored(id: string) {
  const file = `${dirOf(id)}/session.json`;
  if (!existsSync(file)) throw new Error(`No stored session for errand ${id}`);
  const { key, session } = JSON.parse(readFileSync(file, "utf8"));
  const admin = adminSigner();
  const result = await altanaClient(true).revokeSession({
    wallet: { address: admin.address },
    signer: admin,
    session: deserializeSession(session, signerFromPrivateKey(key as Hex)),
  });
  return result.transactionHash;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "revoke") {
    console.log("revoked in", await revokeStored(argv[1] ?? ""));
    return;
  }

  const args = parseArgs(argv);
  const id = `${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString("hex")}`;
  const record: ErrandRecord = {
    id,
    question: args.question,
    requester: args.requester,
    createdAt: new Date().toISOString(),
    capUsd: args.capUsd,
    spentUsd: 0,
    payer: args.payer,
    answer: "",
    sources: [],
    receipts: [],
    stoppedBecause: "running",
  };

  let payer: Payer;
  let revoke: (() => Promise<string | undefined>) | undefined;

  if (args.payer === "fake") {
    payer = new FakePayer(fakeData);
  } else {
    const client = altanaClient(true);
    const admin = adminSigner();
    const sessionKey = generatePrivateKey();
    console.log(`Granting a session key: cap $${args.capUsd}, x402 in USD₮ only, expires in 1 hour…`);
    const granted = await client.grantSession(errandSessionOptions(toAtomic(args.capUsd), sessionKey, SESSION_SECONDS));
    if (granted.status !== "granted") throw new Error(`Grant failed: ${JSON.stringify(granted.legs)}`);

    // Kept on disk (gitignored) only so a crashed run can still be revoked with `errand revoke <id>`.
    mkdirSync(dirOf(id), { recursive: true });
    writeFileSync(`${dirOf(id)}/session.json`, JSON.stringify({ key: sessionKey, session: serializeSession(granted) }));

    record.wallet = admin.address;
    record.session = { grantTx: granted.transactionHash, expiresAt: new Date(granted.expiry * 1000).toISOString(), status: "live" };
    save(record);

    payer = new AltanaSessionPayer(client, granted, CHAIN_ID);
    revoke = async () => {
      const result = await client.revokeSession({ wallet: { address: admin.address }, signer: admin, session: granted });
      return result.transactionHash;
    };
  }

  const guard = new Guard({ capUsd: args.capUsd, maxPerCallUsd: MAX_PER_CALL_USD, allowed: DEFAULT_ROUTES, payer });
  console.log(`Errand ${id} for ${args.requester}: ${args.question}`);

  try {
    const result = await runErrand(args.question, guard);
    record.answer = result.answer;
    record.sources = result.sources;
    record.stoppedBecause = result.stoppedBecause;
  } catch (err) {
    record.answer = `The errand stopped with an error: ${err instanceof Error ? err.message : String(err)}`;
    record.stoppedBecause = "error";
  } finally {
    record.receipts = guard.receipts;
    record.spentUsd = guard.spentUsd;
    if (revoke && record.session) {
      try {
        record.session.revokeTx = await revoke();
        record.session.status = "revoked";
      } catch (err) {
        console.error(`Revoke failed, run: npm run errand -- revoke ${id}`, err instanceof Error ? err.message : err);
      }
    }
    save(record);
  }

  console.log(`Spent $${record.spentUsd.toFixed(4)} of $${record.capUsd}; ${guard.receipts.length} receipts.`);
  console.log(`Report: ${dirOf(id)}/report.html`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
