import { createPublicClient, erc20Abi, formatUnits, http, type Address } from "viem";
import { celo } from "viem/chains";
import { rpcUrl, TOKENS } from "./config.js";

export const publicClient = createPublicClient({ chain: celo, transport: http(rpcUrl()) });

export async function balances(address: Address) {
  const [celoWei, usdt] = await Promise.all([
    publicClient.getBalance({ address }),
    publicClient.readContract({ address: TOKENS.USDT, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
  ]);
  return { CELO: formatUnits(celoWei, 18), USDT: formatUnits(usdt, 6) };
}

export const txUrl = (hash: string) => `https://celoscan.io/tx/${hash}`;
export const addressUrl = (address: string) => `https://celoscan.io/address/${address}`;
