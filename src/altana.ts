// One place to build the Altana client, so every transaction it sends carries our attribution tag.
import { CELO, createClient, signerFromPrivateKey } from "@altananetwork/sdk";
import type { Hex } from "viem";
import { attributionTag, env, TOKENS, CHAIN_ID } from "./config.js";

// SDK 1.2.0's CELO config also provisions the wallet on Ethereum (`provisionAlso`), and the relay
// fails that leg with "price unavailable for asset eth". A private-key wallet can be provisioned on
// another chain later, so we leave Ethereum out. (Reported to Altana; see REVIEWS.md.)
export const CELO_ONLY = { ...CELO, provisionAlso: [] };

export const AGENT_IDENTITY = {
  name: "Otsukai",
  description:
    "Send your agent on an errand, with pocket money. Research errands paid over x402 inside an Altana session key.",
  endpoint: "https://github.com/noahadeleye17-coder/otsukai",
};

/** `sending: true` requires the Loops tag, so nothing can go on chain untagged. */
export function altanaClient(sending: boolean) {
  return createClient({
    chains: [CELO_ONLY],
    appCode: sending ? attributionTag() : undefined,
    agentIdentity: AGENT_IDENTITY,
  });
}

export function adminSigner() {
  return signerFromPrivateKey(env("ALTANA_ADMIN_KEY") as Hex);
}

/**
 * Session permissions for one errand: x402 in USD₮ only, capped at the allowance, with one allowed
 * call (USD₮ transfer, for the purse fallback). Omitting `calls` would allow every target.
 */
export function errandSessionOptions(capAtomic: bigint, sessionKey: Hex, seconds: number) {
  const admin = adminSigner();
  return {
    wallet: { address: admin.address },
    signer: admin,
    chainId: CHAIN_ID,
    sessionSigner: signerFromPrivateKey(sessionKey),
    expiry: Math.floor(Date.now() / 1000) + seconds,
    permissions: {
      calls: [{ to: TOKENS.USDT, signature: "transfer(address,uint256)" }],
      spend: [{ token: TOKENS.USDT, limit: capAtomic, period: "day" as const }],
    },
    x402Tokens: [TOKENS.USDT],
    feeToken: TOKENS.USDT,
  };
}
