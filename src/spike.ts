// Friday spike: prove the three risky things on mainnet with a few cents of faucet money.
//
//   npm run spike -- wallet        no tx: prints the Altana wallet address and balances
//   npm run spike -- quote         no tx: what a session grant would cost (add `register` to include key registration)
//   npm run spike -- grant         tx: grants a 1-hour session, capped at 0.02 USD₮, x402 on USD₮
//   npm run spike -- pay           x402: one $0.005 Reddit search on buy, paid by the session key
//   npm run spike -- tag <txHash>  no tx: reads the attribution tag back from a transaction
//   npm run spike -- revoke        tx: revokes the session
//
// Every command that sends anything refuses to run until ATTRIBUTION_TAG is set.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deserializeSession, getKey, parseAttribution, serializeSession, signerFromPrivateKey, type Session } from "@altananetwork/sdk";
import { verifyTx } from "@celo/attribution-tags";
import { generatePrivateKey } from "viem/accounts";
import type { Hex, PublicClient } from "viem";
import { adminSigner, altanaClient as altana, errandSessionOptions } from "./altana.js";
import { BUY_GATEWAY, CHAIN_ID, TOKENS } from "./config.js";
import { balances, publicClient } from "./chain.js";

const SESSION_FILE = ".spike/session.json"; // holds the session's private key: gitignored
const SESSION_CAP = 20_000n; // 0.02 USD₮ (6 decimals) for the whole hour
const SESSION_SECONDS = 60 * 60;

const admin = adminSigner();

async function walletAddress() {
  const wallet = await altana(false).createWallet({ signer: admin }); // counterfactual, no tx
  return wallet.address;
}

const grantOptions = (sessionKey: Hex) => errandSessionOptions(SESSION_CAP, sessionKey, SESSION_SECONDS);

function loadSession(): Session {
  if (!existsSync(SESSION_FILE)) throw new Error("No session yet: run `npm run spike -- grant` first");
  const { key, session } = JSON.parse(readFileSync(SESSION_FILE, "utf8"));
  return deserializeSession(session, signerFromPrivateKey(key));
}

async function main() {
  const [command, arg] = process.argv.slice(2);

  switch (command) {
    case "wallet": {
      const address = await walletAddress();
      console.log("Altana wallet (claim both faucets to this):", address);
      console.log("Balances:", await balances(address));
      console.log("Explorer:", `https://celoscan.io/address/${address}`);
      return;
    }

    case "quote": {
      const quote = await altana(false).quoteGrantSession({ ...grantOptions(generatePrivateKey()), register: arg !== "register" });
      console.log(JSON.stringify(quote, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
      return;
    }

    case "grant": {
      const key = generatePrivateKey();
      const result = await altana(true).grantSession(grantOptions(key));
      console.log("status:", result.status, "tx:", result.transactionHash);
      console.log("agent identity:", result.agentIdentities);
      // Read the key back from the account: it must not be an admin key, and must expire in ~1 hour.
      const onchain = await getKey(publicClient as unknown as PublicClient, result.walletAddress, result.keyHash);
      console.log("onchain key:", { isSuperAdmin: onchain.isSuperAdmin, expiry: new Date(onchain.expiry * 1000).toISOString() });
      if (onchain.isSuperAdmin) throw new Error("Session key came back as super admin: revoke it now");
      mkdirSync(".spike", { recursive: true });
      writeFileSync(SESSION_FILE, JSON.stringify({ key, session: serializeSession(result) }, null, 2));
      if (result.transactionHash) console.log(`Check the tag: npm run spike -- tag ${result.transactionHash}`);
      return;
    }

    case "pay": {
      const session = loadSession();
      const before = await balances(session.walletAddress);
      const res = await altana(true).fetchWithX402({
        session,
        url: `${BUY_GATEWAY}/v1/social/reddit/posts/search`,
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: "student bank account Nigeria", sort: "relevance", timeRange: "year" }),
        },
        chainId: CHAIN_ID,
        preferRail: "eip3009",
      });
      const body = await res.text();
      console.log("HTTP", res.status);
      console.log("payment-response:", res.headers.get("payment-response") ?? res.headers.get("x-payment-response"));
      console.log("body (first 600 chars):", body.slice(0, 600));
      console.log("USD₮ before/after:", before.USDT, "->", (await balances(session.walletAddress)).USDT);
      return;
    }

    case "tag": {
      if (!arg) throw new Error("Usage: npm run spike -- tag <txHash>");
      const hash = arg as Hex;
      const tx = await publicClient.getTransaction({ hash });
      console.log("Altana parser:", parseAttribution(tx.input));
      console.log("Celo verifyTx:", await verifyTx({ client: publicClient, hash }));
      return;
    }

    case "revoke": {
      const session = loadSession();
      const result = await altana(true).revokeSession({
        wallet: { address: admin.address },
        signer: admin,
        session,
        feeToken: TOKENS.USDT,
      });
      console.log("status:", result.status, "tx:", result.transactionHash);
      return;
    }

    default:
      console.log("Commands: wallet | quote | grant | pay | tag <txHash> | revoke");
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
