# Handover: Polkadex Orderbook front end

For Vivek, and for anyone else who picks up this repository. Written 2026-11-18
from `main` at `3af42c4`, after a full independent review
(`reviews/2026-11-18-full-review.md`). Read this first, then `SPRINTS.md`,
which always says where development stands and what comes next.

If you use an AI coding assistant, give it `AI-ASSISTANT-PROMPT.md`.

---

## 1. What this is, in five sentences

1. A web app where people trade on the Polkadex venue: an off-chain matching
   engine whose results the Polkadex chain settles (`VenueSettlement` pallet).
2. It replaces the old Polkadex Orderbook (the `ocex` pallet and its backend,
   now decommissioned) and grew out of the Mitrio build, rebranded back to
   Polkadex with the original colours on 2026-10-28.
3. It is a static bundle (Vite, React 18, TypeScript, Tailwind) that can be
   served from our domain or from IPFS; it keeps no server-side state of ours.
4. Live data (book, trades, orders, balances) comes from the venue gateway.
   History is meant to come from the chain through a SubQuery indexer, cached
   in the browser. That second part is not built yet.
5. The trading key on each device is a limited proxy key. It can trade but can
   never move funds out; withdrawals are signed by the user's wallet. Decision
   D7 sets the target limits (USDT markets, 1,000 USDT a trade, 5,000 USDT a
   rolling window, 90 windows). Today's code grants one market only, and
   renewal and raising a limit are not built yet.

## 2. The three objectives (from the CEO, 2026-10-29)

| | Objective | Where it is specified | Where it stands |
|---|---|---|---|
| O1 | No central database of trade history. Trades are proven on chain; the indexer is a rebuildable cache; the browser keeps its own copy | `ARCHITECTURE.md` 3 and 4, `INDEXER.md` | Design agreed (decision D1). Venue side: `outcomes_root` in the snapshot summary arrives with venue PR #33. Front-end code: not started |
| O2 | As easy as Binance, in words a fifth grader can read | `PRODUCT.md` 3 and 5, `UX.md` | The Simple buy/sell screen is at parity. The journey around it (connect, set up, add funds, history, send to wallet) takes about 31 to 35 actions and 5 to 6 wallet prompts against a target of about 12 and 2 to 3 |
| O3 | An Advanced view for seasoned traders | `UX.md` 2.3, `FEATURE-COMPLETION.md` FC-12 | Basic terminal: limit and market, click-to-fill, cancel, cancel all. Most speed features missing |
| - | Everything rebrandable with little effort | `REBRANDING.md` | Name, colours and logo are one place each. Chain name, token symbol and about half the sentences are not yet |

## 3. How the pieces fit

```
browser
  screens          src/pages, src/features, src/components, src/ui
  words            src/copy               (every user-facing sentence)
  names, colours   src/config/brand.ts, src/index.css
  hooks            src/core/hooks, src/core/providers
  venue service    src/core/utils/orderbookService/venue/   (meant to be the only caller of src/venue)
  venue API layer  src/venue/             (YOUR TEAM's: REST, streams, codec, signing, nonces, exit)
  pure logic       src/lib/**             (no React or I/O; new modules import-free)
  indexer client   src/lib/indexer        (to be built, sprint 3)
        |                   |                    |                 |
  venue gateway      Polkadex chain       SubQuery indexer      datafeed
  (live)             (custody, proofs)    (history cache)       (reference prices)
```

`ARCHITECTURE.md` section 2 lists, for every figure on screen, its live source,
its history source and whether the browser caches it.

## 4. What exists today (summary of the review)

Healthy: `tsc` clean, 3,224 tests pass, all nine guards pass, the build
succeeds, the IPFS build verifies.

| Area | State |
|---|---|
| Simple buy and sell (`src/features/simpleTrade`) | The best part of the app: spend-first amounts, chips, live estimate, review sheet, result screen with checked balances, price guard, set-my-price, waiting trades and stopping them, recent prices, plain reasons for refusals |
| Recovery (increments 4 to 32) | About 2,400 lines of careful code for lost replies: saved order and stop journals, deposit recovery with files and archive-node choice, device-removal receipts. Correct in spirit, no live-wallet evidence, and its expert words reach beginner screens |
| Connect and setup (`src/features/connect`) | Works, but asks for a "trading account", a pair and two limits, and shows the seed phrase in clear text |
| Funds (`/wallet`, `/wallet/transfer`, `/wallet/withdraw`) | Still the two-account model (Funding and Trading panels, Deposit, Withdraw, Transfer). No "Send to wallet" flow exists |
| History (`/wallet/activity`) | The gateway's recent window only, no dates, no coverage label |
| Advanced (`ProTerminal` in `src/pages/Trade.tsx`) | Basic terminal; the market selector has one option |
| Exit when the venue is down (FC-16) | Primitives in `src/venue/exit.ts`; no screen |
| Indexer and browser cache | Not started |

The review lists every defect with file and line. The ones to know about before
you touch anything:

- **Device scope covers one market** (`src/lib/account/deviceScope.ts:30`), so
  a user set up on PDEX/USDT is refused on BTC/USDT. Decision D7 says all USDT
  markets. Sprint 4 lists every market with the same quote coin; the venue team
  should confirm the longest list `ProxyScope.markets` accepts (Q7). Careful:
  an **empty** list means every market with no quote restriction, so an empty
  list must never be sent by mistake (for example before the market list loads).
- **Device keys are stored with an empty password**, while the unlock prompt
  says the key is encrypted. D7's limits are the real protection; the copy must
  say so or the key must get real protection. Decision pending (section 7).
- **No Content-Security-Policy** anywhere. Sprint 13.
- **Dormant Google Drive key backup** still wired into the connect provider.
  It contradicts the decentralisation rule. Sprint 13 deletes it.
- **`num()` in `src/lib/format.ts` turns unknowns into "0"**. Do not use it for
  anything that can be missing. Sprint 1 fixes it.

## 5. The plan from here

`RELEASE-BACKLOG.md` holds the epics and stories with acceptance criteria and
their `FEATURE-COMPLETION.md` IDs. `SPRINTS.md` holds the order, one branch per
sprint, with a status line for each. In short:

1. **Sprints 1 to 9 (milestone M1): the beginner journey works end to end.**
   Defects and guards, one vocabulary, the indexer client against a fixture,
   one-screen setup, Get a wallet, add funds in place, History v2, Send to
   wallet, one-balance Funds.
2. **Sprint 10 adopts venue PR #33** whenever it merges; it jumps the queue.
3. **Sprints 11 and 16 finish O1** (transfers, then trades and past orders
   from the signed files) once the testnet indexer exists (question Q3) and
   PR #33 is in.
4. **Sprints 12 to 20:** demo mode, legacy removal and security headers, the
   Advanced terminal at parity, Home and Markets, the exit screen, Help, USD
   estimates and longer charts.
5. Then qualification: live-wallet evidence for every FC row, two independent
   IPFS origins, accessibility, the usability test in `UX.md` section 8.

Setup cost: decision D8 has the treasury pay first-time setup through the
venue's sponsor endpoint (ask V3). Until it is deployed on the reset testnet,
setup costs the user one paid wallet confirmation, which needs some PDEX.

**New recovery features are frozen** until the journey (M1) and the first
indexer slice land. What exists stays; its screens are simplified to one status
line with details behind it.

## 6. How work flows

- One branch per sprint, named in `SPRINTS.md`. A new sprint branch starts from
  the latest branch named in `SPRINTS.md` "Current state". Merge them in order.
  When `main` moves for another reason (venue PRs, PR #33), rebase the open
  sprint branches on it before merging.
- Ajeesh reviews and merges into `main`. Venue API changes stay in your PRs to
  this repository under `src/venue/` (ask V2).
- Every sprint updates `SPRINTS.md` (status, commit, what is left) and, when it
  closes acceptance, `FEATURE-COMPLETION.md` with evidence. That is how the next
  person picks up the pieces: read the top of `SPRINTS.md`.
- A sprint is done when: `tsc` is clean, the full test suite passes with
  `.env.example` sourced, `yarn guards` passes, `yarn build` succeeds, an
  independent review has been answered, and `SPRINTS.md` says what was done and
  what was not.

Commands:

```
nvm use
yarn install
cp .env.example .env
yarn dev
node node_modules/typescript/bin/tsc --noEmit
set -a && . ./.env.example && set +a && npx vitest run
yarn guards
yarn build
yarn build:ipfs && yarn verify:ipfs
```

## 7. Decisions and answers we are waiting for

| # | Who | Question | Default if no answer |
|---|---|---|---|
| Q3 | Ajeesh | Testnet indexer host and URL, on the chain as reset on 17 Nov | Sprint 3 builds against a fixture; History says it shows the recent window |
| Q4 | Ajeesh | Datafeed host and URL (`orderbook-addons/crypto-data-gateway-be`) | No USD estimates; "not known" shown |
| K1 | Ajeesh | Device key protection: keep D7's limits as the only protection (and say so truthfully), or add a passphrase or a non-extractable browser key | Keep D7, make the copy true, stop showing the seed phrase |
| W1 | Ajeesh | Which wallets the "Get a wallet" sheet recommends | Talisman and SubWallet on a computer, Nova and SubWallet on a phone |
| Q7 | Venue team | Longest `ProxyScope.markets` list the pallet accepts | List every market with the same quote coin; refuse to send an empty list |
| Q8 | Venue team | Fills and outcomes file name, encoding, root computation, with a test vector (ask V1) | Sprint 16 waits |
| V8 | Venue team | Recoverable mapping from a signed withdrawal request to its `withdrawal_id` | Send to wallet ships without lost-reply resolution; FC-06 stays open |
| V3 | Venue team | Sponsored setup deployed on the reset testnet (decision D8: the treasury pays first-time setup) | The user pays for setup in one wallet confirmation |
| V9 | Venue team | Post-reset genesis, pallet name and the block the pallet starts at, for the indexer | Taken from PR #33's `.env.example` |
| V10 | Venue team | `exitGate` refusals and disputed-claim holds as a table of user-visible states | Sprint 19 drafts it and asks |
| V11 | Venue team | Who wires `src/venue/chain.ts`, `claims.ts` and `exit.ts` into the service layer | The front end does, in sprints 8 and 19 |
| PR #33 | Ajeesh | Merge `venue/api-d36488f` (approved, CI green) | Sprint 10 waits |

## 8. Rules that will fail a PR here

`ENGINEERING-RULES.md` has the full list with the defect behind each. The ones
that bite most often:

1. Every user-facing sentence lives in `src/copy/`. Simple-view sentences are
   at most 15 words, short words, and pass `copyProblems` in `src/copy/check.ts`.
2. No em dashes or en dashes anywhere, code, comments or docs. Plain hyphens.
3. The product name, chain name and token symbol come from `src/config/brand.ts`;
   colours from tokens in `src/index.css`.
4. Never render an unknown as a value: not "0", not "No results" after a failed
   read, not a spinner that will never stop.
5. Amounts are decimal strings or bigints end to end. A JavaScript number for
   money is a bug.
6. An uncertain write is never retried automatically and never reported as
   failed. Save before send, lock across tabs, resolve from evidence.
7. History never comes from a server of ours.
8. Screens never import `src/venue/` directly; go through the venue service.
   (About 27 files outside it still do; do not add more.)
9. EVM libraries load only under the Bridge route.
10. Tests use `.env.example`: `set -a && . ./.env.example && set +a` first.
11. CI runs only four of the nine guards until sprint 1; run `yarn guards`
    yourself.

## 9. Where to read more

| Question | Document |
|---|---|
| What are we building and why | `PRODUCT.md` |
| How should each screen look, move and talk | `UX.md` |
| Where does each figure come from | `ARCHITECTURE.md` |
| What must the indexer serve | `INDEXER.md` |
| What counts as done for each feature | `FEATURE-COMPLETION.md` |
| What is next | `SPRINTS.md`, `RELEASE-BACKLOG.md` |
| What did each past increment do and why | `UX-IMPLEMENTATION-03.md` to `-32.md` |
| What went wrong on the old testnet | `UX-LEARNINGS-FROM-TESTNET.md` (sections 5, 6 and 7 first) |
| How does the engine settle and stay verifiable | `MATCHING-ENGINE-WHITEPAPER.md` |
| How do I host it on IPFS | `IPFS.md` |
| The venue API layer | `src/venue/README.md` |
