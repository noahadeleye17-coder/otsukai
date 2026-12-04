# Otsukai (おつかい)

"Send your agent on an errand, with pocket money." Entry for Celo's Agents Open for Business hackathon
(https://www.loops.house/agents-open-for-business), Altana Smart Agentic Wallets track only.
Registration and submission close Mon Dec 7, 09:00 GMT.

When Noah says "start", do the research-and-plan task below. Do NOT write app code until he approves PLAN.md.

## Setup first

Run `npx loopshouse add agents-open-for-business` in this folder (needs Node 20.12+; check `node -v` first).
It installs the Loops CLI and this hackathon's skill, and opens a browser sign-in that Noah approves.
Use that skill to get our attribution tag, query Altana's and Celo's docs, and later to self-evaluate
against the judging criteria and manage the submission.

## Rules

- Celo mainnet only (testnet references in the repo are fine)
- The agent registers on ERC-8004 from its own wallet (required)
- Public GitHub repo at registration, still live at judging
- An attribution tag on every transaction we want counted
- Code written from Nov 20. Sponsored gas doesn't count
- Paid calls on buy (usebuy.ai) count in our favour as real use

## Money

Free builder faucets only (0.25 CELO and 0.10 USDT per claim). No personal money. Keep every paid call tiny.

## Altana track

The agent acts from a non-custodial Altana smart agentic wallet under a session key a person grants
(spend cap, contract allowlist, expiry), enforced onchain and revocable in one tx. Agents paying their own
way over x402 inside the cap are in scope. Judged 25% each: execution, clear value proposition, traction
from tagged onchain activity, a named user with a real job done.

## The product

A person gives a research question and grants a session key on their Altana wallet with a small cap, an
allowlist of only the paid services the errand needs, and a short expiry. Otsukai plans the errand, buys
searches and data from services on buy over x402 one call at a time, never past the cap or off the list, and
returns a report: the answer with sources, a receipt for every paid call (what, price, tx), and the change
left. The person can revoke the key in one tx.

## The task

1. Research: Altana docs (docs.altana.network), x402 on Celo (x402.celo.org), buy and its service catalog
   (which search/data services exist, prices, how an agent pays), ERC-8004 on Celo, the attribution tag repo.
   Tell Noah exactly what he must set up himself (wallets, faucet claims, keys) and in what order, and anything
   that could block us on mainnet.
2. Challenge the plan honestly: what's weak, what to cut for 2.5 days.
3. Plan: stack, session key limits, how x402 payments run inside the cap, how the tag is added, ERC-8004
   registration, the report UI, how real users run errands, the demo, and an hour-by-hour plan for Fri to Sun.

Write it to PLAN.md and stop.

## Always

- Never ask Noah to paste private keys, seeds or API keys into chat
- Senior-level review before any push
- Commit messages in plain human English, no Co-Authored-By or any AI attribution lines
