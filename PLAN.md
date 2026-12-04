# Otsukai: plan

Status: draft for Noah's approval, Fri Dec 4. Nothing is built yet.
Deadline: Mon Dec 7, 09:00 GMT (10:00 WAT). Track: Altana Smart Agentic Wallets.

---

## 0. The three things that change the plan

1. **buy has no general web search.** I checked the live catalog (`gateway.usebuy.ai/v1/catalog`, 171 routes).
   It has no Google/SERP, news, page fetch or article extract. It does have: X post search ($0.004), Reddit search
   and Reddit post/comment reads ($0.005), YouTube search, captions and comments ($0.005 to $0.019), flight search
   ($0.023), LinkedIn reads and job search ($0.023 to $0.10), a rented headless browser ($0.0036 a minute) and two
   closed-beta LLMs ($0.01). So "find grants my startup can apply for" is not an errand buy can do well.
   "What do people in Lagos say about student banks?", "Is this course worth it, according to Reddit and YouTube?"
   and "Cheapest flight Lagos to Accra on Jan 10" are errands it can do.
2. **x402 payments carry no attribution tag today.** Celo's facilitator does not write ERC-8021 tags yet
   (attribution-tags BUILDERS.md, x402-rs PR #99). buy's gateway settles its own payments. So the buy calls count
   for us as "paid calls on buy", but the *tagged transactions* criterion has to come from the Altana wallet's
   own transactions: session grant, top-ups, revoke and ERC-8004 registration.
3. **Altana's x402 spend cap is enforced by the SDK, not the chain.** Altana docs (`/sdk/x402`): onchain caps apply
   inside `execute`. An x402 signature does not pass through `execute`. `fetchWithX402` checks the cap before it
   signs, but a raw signature would not be stopped. The onchain part is narrower: the session key can only make a
   valid ERC-1271 signature for checker contracts the wallet approved (here, the USD₮ contract).
   We should say this plainly in the README rather than claim "the chain enforces every payment".

## 1. What Noah sets up himself, in this order

Never paste a key, seed or API key into chat. Wherever a secret is needed, put it in `.env` yourself (it is gitignored).

1. **Loops sign-in.** Run `loops auth login` and approve it in the browser within 2 minutes (my first attempt timed
   out). After that I read our attribution tag with `loops project get`. Nothing goes on mainnet before the tag.
2. **Confirm enrollment** (`loops enroll` is safe to re-run; it asks for your display name, plus optional location and age bracket).
3. **GitHub:** a public repo `otsukai` under your account. Tell me the URL or let me create it with `gh`.
4. **Anthropic API key** in `.env` as `ANTHROPIC_API_KEY` (the agent's planner and writer). Decision needed: this is
   your own API spend, roughly cents per errand. The alternative is buy's $0.01 closed-beta LLM, which may refuse us.
5. **Wallet keys:** I write a small script that generates the Altana admin key and the agent EOA key straight into
   `.env`, and prints only the public addresses. You keep `.env` backed up somewhere private.
6. **Faucets:** claim 0.25 CELO (code PM2M4C) and 0.10 USD₮ (code QXO4ND) to the **Altana wallet address** the
   script prints. CELO pays the one-time Keystore registration; USD₮ pays buy calls and relay fees.
   Claim again if the faucet allows repeat claims.
7. **Accounts for the form:** your X handle, follow @Celo and @CeloDevs, a payout wallet on Celo, team contacts.
8. **Altana Telegram:** join it (link not in the docs I read; ask on Loops or X). Bug reports there earn 5,000 XP each.
9. **Named users:** line up 3 to 5 real people today, each with one real question that fits buy (see section 3).

## 2. Mainnet blockers, ranked

| Risk | How we find out | Fallback |
|---|---|---|
| **CONFIRMED Fri:** Altana's Keystore registration costs ~9.1 CELO (~$0.50; the SDK sends 10.03 CELO and refunds the spare 10%), always in CELO, once per wallet. The faucet gives 0.25 CELO a claim | `npm run spike -- quote` | Ask Altana for ~10 CELO for the build wallet (sponsor support), or Noah decides to add ~$0.55 of CELO himself. Swapping faucet USD₮ to CELO only gets ~1.8 CELO |
| **Fri:** SDK 1.2.0 can't create a Celo wallet: the Ethereum provisioning leg fails at the relay | `npm run spike -- wallet` | Fixed in our code with a Celo-only network config; written up in REVIEWS.md for XP |
| buy lists flight search as unavailable today | live catalog | Drop flight check unless it comes back |
| Celo facilitator or buy's gateway rejects an ERC-1271 (smart wallet) x402 signature | Friday spike: one $0.004 X search paid by the Altana session through `fetchWithX402` | **Purse design:** the session key `execute`s one capped USD₮ `transfer` into a fresh agent EOA per errand, the EOA pays buy over `@x402/fetch`, leftover change goes back in a tagged tx. The cap is then fully onchain |
| The tag suffix doesn't survive Altana's relay | Friday spike: one tiny tagged `execute`, then `verifyTx` / `verifyIntents` on the hash | Ask Altana in Telegram (also an XP review). Last resort: ERC-8004 registration and refunds from the agent EOA with `withAttribution` |
| Faucet budget runs out: $0.10 USD₮ is about 20 cheap calls minus relay fees | Measure the relay fee on the first `execute` | Cheapest routes only, 3 to 5 calls per errand, repeat faucet claims |
| Altana's Celo code paths are untested by me (docs samples are BNB) | Spike | Altana MCP / GitHub issues |
| buy beta outages | `gateway.usebuy.ai/health` | Retry later; nothing else to swap in on buy |

## 3. Challenging the plan honestly

- **Pick errands buy can actually do.** Drop grants/scholarships/internships as headline errands. They need web search.
  Keep three errand types:
  - **Word on the street:** what people say about a product, course, bank, phone, landlord area (Reddit + X + YouTube comments).
  - **Is this video worth it:** summarise a YouTube video or channel from captions and comments.
  - **Flight check:** cheapest fares for a route and date ($0.023 a search; one or two per errand).
- **"Independent users" is the weakest criterion.** Asking students to create an Altana wallet and fund it in 2.5
  days won't happen at any scale. Plan: every errand gets its *own* session key from Noah's wallet (grant, spend,
  revoke = 2 to 3 tagged txs per errand), and the requester is named on the receipt. That's honest repeat use for
  named people, from one wallet. Stretch: 1 or 2 friends with their own passkey wallet, if the browser flow works on Celo.
- **Cut:** a polished web app, user accounts, Self Agent ID, ERC-8004 reputation feedback, Agent402 (not on buy,
  USDC only), multi-chain, a generic "any service" planner.
- **Keep:** one CLI command (`otsukai run "question" --cap 0.03 --for "Ada, UNILAG"`), one static HTML report per errand,
  the revoke button/command. That is the whole product, and it covers all four criteria.

## 4. The build

**Stack:** Node 22 + TypeScript, `@altananetwork/sdk`, `viem`, `@x402/fetch` + `@x402/evm` (purse fallback),
`@celo/attribution-tags@^0.5`, `@anthropic-ai/sdk` (Claude Sonnet 5.5), a tiny Hono server to view reports. No database:
each errand is a folder `errands/<id>/` with `errand.json`, `receipts.json`, `report.html`.

**Session key per errand** (`grantSession`):
- `spend`: USD₮ `0x48065fbB…3D5e`, limit = the errand allowance (e.g. 30,000 = $0.03) plus the relay fee, period `day`
- `calls`: only USD₮ `transfer` (purse design) or none needed beyond the x402 checker (direct design)
- `x402Tokens: [USD₮]` (direct design) so the token is approved as the signature checker
- `expiry`: now + 1 hour; `chainId: 42220`
- Revoke with `revokeSession` as soon as the report is written, or on `otsukai revoke <id>`

**Paying inside the cap:** our own guard wraps every paid call. It checks the route against the errand's allowlist,
reads the 402 quote, and refuses if spent + quote > cap. Then it pays (`fetchWithX402`, or the purse EOA) and writes
a receipt: route, what it bought, price, tx hash, time. The onchain cap stays the hard limit underneath.

**Tag:** one place. Every Altana `execute` call's `data` gets `toDataSuffix(TAG)` appended; every EOA client is
built with `.extend(withAttribution(TAG))`. The first mainnet tx is verified with `verifyTx` before anything else is sent.

**ERC-8004:** host `agent.json` (name, description, services: web, `x402Support: true`) in the repo via GitHub raw
URL, call `register(agentURI)` on `0x8004A169…a432` **from the agent wallet** (the Altana wallet via `execute`, tagged),
read the `agentId` from the `Registered` event, add `registrations` to the file, `setAgentURI`.

**Agent loop:** Claude gets the question, the allowance and a short tool list (only the allowlisted buy routes with
prices). It plans, calls tools one at a time through the guard, stops when the answer is good enough or money runs
low, then writes the answer with sources. The report shows: answer, sources (links to the Reddit/X/YouTube items),
the receipts table with celoscan links, total spent, change left, session key status (live / revoked + tx).

**Real users:** Noah collects questions from named people (WhatsApp/DM is fine), runs the errand, sends them the
report link, and records their one-line reaction and what it saved them. Each errand is logged in `USERS.md`.

**Demo (2 to 3 min):** a question from a named user, the grant tx on celoscan, the agent buying calls live with the
running total, the report with receipts and change, the revoke tx, then a second session that tries to overspend and
gets refused.

## 5. Hour by hour (WAT)

**Fri Dec 4**
- Now to +1h: Loops sign-in, tag, enrollment, GitHub repo, `.env` key script, faucet claims
- +1h to +3h: **spike** on mainnet: create Altana wallet, grant a session, one tagged `execute` (verify tag), one
  $0.004 buy call via `fetchWithX402`. Decide direct vs purse design from the result
- +3h to +4h: repo skeleton, README stub, `agent.json`, push before the AskBots review
- Evening: guard + receipts + first full errand end to end

**Sat Dec 5**
- Morning: Claude agent loop, the three errand types, report HTML
- Midday: ERC-8004 registration (tagged), revoke command, overspend refusal test
- Afternoon/evening: first 3 real errands for named people; post 1 or 2 Altana product reviews with tx hashes

**Sun Dec 6**
- Morning: more real errands (aim 8 to 10 total), fix what users hit
- Afternoon: README (reproduce in 5 commands), screen-recorded demo, X post
- Evening: `loops project create` draft → your approval → `--confirm`; then `loops evaluate --sponsor altana` and fix gaps

**Mon Dec 7, before 10:00 WAT:** final `loops project get` check (agent wallet, tag, ERC-8004 ID all present), repo public.

## 6. Decisions I need from you

1. Approve the errand reframe (word on the street, video worth it, flight check) instead of grants.
2. Anthropic API key (your spend, cents per errand) or try buy's closed-beta LLM.
3. OK to start the Friday spike on mainnet with faucet funds once the tag is in hand.
