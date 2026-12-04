import "dotenv/config";
import type { Address } from "viem";

// Celo mainnet (chain 42220). Addresses from docs.altana.network/concepts/networks and x402.celo.org.
export const CHAIN_ID = 42220;

export const TOKENS = {
  // USD₮: 6 decimals, EIP-3009, domain "Tether USD" / "1". This is the token the faucet pays out.
  USDT: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address,
  USDC: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C" as Address,
} as const;

export const ERC8004_IDENTITY_REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as Address;

export const BUY_GATEWAY = "https://gateway.usebuy.ai";
export const BUY_PAY_TO = "0x20faAca5F980E29639A0FCC6dcA6988E18ed333B" as Address;

export function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set in .env`);
  return value;
}

export function rpcUrl(): string {
  return process.env.CELO_RPC_URL?.trim() || "https://forno.celo.org";
}

// The tag must be exactly what Loops assigned. Refuse anything else rather than send an untagged tx.
export function attributionTag(): string {
  const tag = env("ATTRIBUTION_TAG");
  if (!/^[a-z0-9_]{1,32}$/.test(tag)) {
    throw new Error(`ATTRIBUTION_TAG "${tag}" is not a valid ERC-8021 code`);
  }
  return tag;
}
