# Request to Altana for CELO (post in the Loops event chat and Altana's Telegram)

---

Hi Altana team 👋 I'm Noah, building **Otsukai** for Agents Open for Business (Altana Smart Agentic Wallets track).

Otsukai sends an agent on a research errand with pocket money: a person grants a 1-hour session key on an Altana
wallet on Celo, capped at a few cents of USD₮, and the agent pays for Reddit/X/YouTube searches on buy over x402,
then comes back with the answer, a receipt for every paid call, and the change. The key is revoked when the errand ends.

I'm blocked on the first step: the KeyStore registration for a new wallet on Celo costs ~9.1 CELO
(the SDK sends 10.03 CELO), and the builder faucet gives 0.25 CELO per claim. Could you send **~10.5 CELO** to my
build wallet so I can register it and grant session keys?

**Wallet:** `0xcd3a4f40B41b005B4ed7f555f87716a81375a751` (Celo mainnet)
https://celoscan.io/address/0xcd3a4f40B41b005B4ed7f555f87716a81375a751

It will be used only for: the one-time KeyStore registration, the wallet's ERC-8004 identity, and session key
grants/revokes for real users' errands, all tagged for the hackathon.

Also found while setting up (SDK 1.2.0): `createWallet` on `CELO` fails with
`price unavailable for asset AssetUid("eth")` because `CELO.provisionAlso` adds an Ethereum leg the relay can't
price. Workaround `{ ...CELO, provisionAlso: [] }` works for private-key wallets. Happy to post full repro in the
SDK bug report channel.

Thanks!
