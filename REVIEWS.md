# Altana product review drafts

Posted in the SDK - Bug Report channel of Altana's Telegram. Each one needs a mainnet session-key tx hash before posting.

## 1. `createWallet` on CELO fails: "price unavailable for asset eth"

- SDK: `@altananetwork/sdk` 1.2.0, viem 2.58.10, Node 24, Windows
- Steps: `createClient({ chains: [CELO] })`, then `client.createWallet({ signer: signerFromPrivateKey(key) })` with a fresh key
- Expected: the wallet is provisioned on Celo
- Actual: the relay rejects `wallet_upgradeAccount` with `chainId: "0x1"` and
  `price unavailable for asset AssetUid("eth")`. Same result on retry.
- Cause: `CELO.provisionAlso` is `[ETHEREUM]`, so every Celo wallet is also provisioned on Ethereum, and the
  relay can't price that leg. A Celo-only user cannot create a wallet at all.
- Workaround: `createClient({ chains: [{ ...CELO, provisionAlso: [] }] })` works for private-key wallets.
  Passkey wallets can't use it, since `provisionAlso` is their only chance to be set up on Ethereum.
- Tx hash: (add the grant tx from the same wallet)
