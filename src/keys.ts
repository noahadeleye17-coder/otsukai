// Generates the Altana admin key and the agent EOA key straight into .env.
// Prints only public addresses. Refuses to overwrite keys that are already set.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const ENV_PATH = ".env";

if (!existsSync(ENV_PATH)) copyFileSync(".env.example", ENV_PATH);
let text = readFileSync(ENV_PATH, "utf8");

function ensureKey(name: string): `0x${string}` {
  const match = text.match(new RegExp(`^${name}=(.*)$`, "m"));
  const current = match?.[1]?.trim();
  if (current) return current as `0x${string}`;
  const key = generatePrivateKey();
  text = match
    ? text.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${key}`)
    : `${text.trimEnd()}\n${name}=${key}\n`;
  return key;
}

const admin = ensureKey("ALTANA_ADMIN_KEY");
const agent = ensureKey("AGENT_EOA_KEY");
writeFileSync(ENV_PATH, text);

console.log("Keys are in .env (back it up somewhere private).");
console.log("Altana admin signer:", privateKeyToAccount(admin).address);
console.log("Agent EOA (purse):  ", privateKeyToAccount(agent).address);
console.log("Run `npm run spike -- wallet` next to get the Altana wallet address for the faucets.");
