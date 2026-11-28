# Release backlog

> **Frozen on 2026-11-28.** The backlog and the iterations are now managed in
> the GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1.
> This file is the backlog as it stood on 2026-11-28. Do not update it. If a
> project item does not state its acceptance criteria, look for the matching
> story here. Four statuses below (A3, D1, B1, R1) predate their merges: all
> four are merged (#50 for A3 and D1, #38, #37).

Epics and stories from the 2026-11-18 review (`reviews/2026-11-18-full-review.md`,
sections 3 and 4), mapped to the stable acceptance IDs in
`FEATURE-COMPLETION.md`. `SPRINTS.md` ordered them into branches.

Story IDs here (A1, C1, D1) are backlog stories. The review's defect IDs are
written with their section ("review 3.1 C2"), and decisions keep `PRODUCT.md`'s
names ("decision D7"). Questions use `ROADMAP.md`'s IDs (Q3, Q7, V8).

Sizes: S up to a day, M one to three days, L three to five days.
"Now" means no one outside this repository is needed to build it.
Status values (as of 2026-11-28): **todo**, **in progress** (sprint named), **done** (sprint and
commit named), **blocked** (on whom). A story marked done has its acceptance
criteria met in code and tests; live qualification is tracked in
`FEATURE-COMPLETION.md`, not here.

---

## Epic A: the beginner journey works end to end (O2)

| ID | Story | FC | Acceptance criteria | Size | Depends on | Now | Status |
|---|---|---|---|---|---|---|---|
| A1 | Fix journey defects | FC-01, 11, 14 | Review defects 3.1 C2 to C8 fixed with tests (dead notification links, wrong History tabs, one-option market selector, connect drops the user's market, false "created the first time you trade", menu that does not exist, dead language control). `/rewards` out of navigation. Review unknowns 3.4 U1, U2, U3, U6 never shown as values. CSV file names from `BRAND`. Brand guard case-insensitive | M | none | yes | done (sprint 1) |
| A2 | One vocabulary | FC-08, 14 | Navigation and view toggle use `UX.md` names (Funds, History inside Funds, Simple and Advanced). Every sentence in the journey's screens and their `lib` helpers comes from `src/copy` and passes `copyProblems`. Concept words typed only in `TERMS`. Legacy `notifications.ts` strings replaced. `copy.test.ts` checks every deck automatically. A guard fails on typed sentences in screens | L | none | yes | in progress (sprint 2 part 1 done; part 2 in sprint 7) |
| A3 | One-screen setup | FC-03, 04 | First visit: one review screen stating D7's limits in plain words and one button; "Change limits" opens today's form. No "trading account" step unless a key already exists. Scope lists every market with the same quote coin as the market the user came from (D7 governs; amend `UX.md` 3.6, which still says one market); the limits are shown in that coin. An empty market list is refused with a test, because empty means every market. No seed phrase on the done screen; a backup file is offered. The user returns to the market and amount they came from | L | Q7. Sponsored path: deployed sponsor (V3) | yes, direct path | done in code (sprint 4, awaiting review): one review screen, every market of the origin quote coin, empty list refused with a test, unknown coin or markets block the button, Change limits opens the form, no seed phrase, backup file offered, return to the market. Q7 unconfirmed (capped at 32 markets, longer refused). The sponsored path is tested against a mock; live it waits on V3 |
| A4 | Get a wallet | FC-04 | No wallet found: a sheet names two wallets with links, three plain steps and "I have one now", which re-checks without a reload. On a phone: links that open the app in each wallet's own browser. Rejection and reconnect tested. Supported wallets recorded | M | W1 (which wallets) | yes | todo |
| A5 | Add funds in place | FC-05 | From Simple, "Add funds" opens a sheet over the trade with the coin and shortfall filled in, the fee and what stays in the wallet, and one confirm. Progress and result in the sheet; on success the buy review opens with the original amount. Recovery panels collapse to one status line with details. "The network has it" and "Ready to trade" shown as separate moments | L | Trading-credit evidence (FC-05) to close fully | yes | todo |
| A6 | Send to wallet | FC-06 | One screen at `/wallet/send` (`/wallet/withdraw` redirects): coin, amount with Max, "Goes to: your wallet", one confirm. Request saved before sending. Tracker survives reload. When funds are ready and not collected automatically, one "Collect" button with its fee stated first, and a plain message when the wallet lacks the fee coin. Sending to another network is a separate, clearly named entry | L | V8 for lost-reply resolution; operator auto-claim evidence | partly | todo |
| A7 | One-balance Funds page | FC-08 | One row per coin: total, ready to trade, held in waiting trades; wallet amount on a second line with "Add". No "funding" or "trading account" words, checked on rendered text. Totals say when a part is unknown. USD estimates with source and age, or "not known" | M, +S for USD | Q4 for USD only | yes, USD later | todo |
| A8 | Home | FC-11 | `/` shows prices and a Buy card; when connected, what you own and anything in flight | M | none | yes | todo |
| A9 | Help and demo mode | FC-14 | Help for each leg of the journey, from the copy deck. Demo mode: a mock venue with its own pretend funds and realistic refusals, clearly labelled, usable for the `UX.md` section 8 test | L | none | yes | todo |

## Epic B: history from the chain (O1)

| ID | Story | FC | Acceptance criteria | Size | Depends on | Now | Status |
|---|---|---|---|---|---|---|---|
| B1 | Indexer client and browser cache | FC-09 | `src/lib/indexer`: typed GraphQL client for the `INDEXER.md` section 3 queries; cursor paging; `_metadata` health; accounts as hex public keys; an IndexedDB store per genesis hash and account with a cursor per list; cache age exposed; clearing loses nothing. `INDEXER_URL` declared in `envKeys.ts` and the env examples; empty is a tested state. Logic tested without a DOM; a contract test against a recorded fixture | L | none to build; Q3 to see it live | yes | done in code (sprint 3, awaiting review): client, cache, coverage and merge against hand-written fixtures; not wired to a screen. Live check waits on Q3 (a testnet indexer), and the trade and order rows on Q8 |
| B2 | Transfers from the chain | FC-09, 05, 06 | Deposits and collected withdrawals read from the indexer, merged with the gateway's in-flight items without duplicates; each row dated, with amount, status and a link to the network record | M | Q3 and the venue handlers in the testnet indexer | code yes | todo |
| B3 | History v2 | FC-09 | Plain tabs (Trades, Transfers, Waiting). Every row dated. A coverage line always visible (recent window, or "Up to date as of 2 minutes ago", or "History is catching up"). CSV exports the requested range with dates, fees and totals. A failed read is never shown as "none" | M | B1 | yes | todo |
| B4 | Trades and past orders from the signed files | FC-09 | Indexer `VenueTrade` and `VenueOrder` rows merged with the gateway's recent trades by `seq:makerOrder:takerOrder`, sorted by trade time; each row says whether a signed snapshot proves it yet; rows of a revoked snapshot marked. `INDEXER.md` updated with the real file name, format and `outcomes_root` (done in sprint 10; the entity fields wait for `formats.md` section 10) | L | PR #33 (done, merged 2026-11-19: file name, root, summary); Q8 (`formats.md` section 10 and the test vector copied into `src/venue/fixtures`), Q3, indexer handler that checks the root | no | blocked (venue, Ajeesh) |
| B5 | Charts and daily figures from covered data | FC-10 | Longer ranges and candles only where coverage is complete; gaps visible; 24-hour change only with 24 hours of data (the live 24-hour figures are B6) | M | B4, or Q4 for reference candles in Advanced | no | blocked (B4 or Q4) |
| B6 | 24-hour figures from the gateway (issue #52) | FC-10, 11, 12 | The ticker's `day` block (X14) mapped in `toTicker`: change from `open_price` and the last price through `dayChange`, quote volume from `quote_amount`, high and low. The trading bar shows change, volume, high and low; the markets list shows change and volume and sorts by them. When `complete` is false the figures say they cover less than a day; a `null` stays unknown, `"0"` is shown as zero. A contract test against a recorded venue reply. The front-end half (one sentence while the venue sends no figures) is done in #53 | S | X14 | no | blocked (venue team) |

## Epic C: Advanced for seasoned traders (O3)

| ID | Story | FC | Acceptance criteria | Size | Depends on | Now | Status |
|---|---|---|---|---|---|---|---|
| C1 | Order form essentials | FC-12 | Available balance, maker and taker rates, fee estimate, 25/50/75/100 chips and slider, exact quantities, a market switcher with search and favourites | M | none | yes | todo |
| C2 | Order controls | FC-12 | Time in force as the venue supports, post only, expiry, each refusal worded through `failureOf`. "Place orders without review" setting, off by default, with a review sheet while it is off. Market orders show an estimate from the book or go as a guarded IOC like Simple | M | none | yes | in progress: time in force, post only and expiry in PR #44; the review preference and the market-order estimate remain (sprint 15) |
| C3 | Speed | FC-12 | Keyboard (B, S, Esc, Enter, arrows in the book), book grouping by tick, side-by-side forms on wide screens, bottom tabs for waiting trades, order history, trade history and funds, cancel all across markets with a count | L | B3 for the history tabs | yes | todo |
| C4 | Stop-limit and OCO | FC-12 | As the venue supports them | M | V4 | no | blocked (venue) |

## Epic D: safety and decentralisation

| ID | Story | FC | Acceptance criteria | Size | Depends on | Now | Status |
|---|---|---|---|---|---|---|---|
| D1 | Device key handling | FC-03 | Review 3.2 S1, S2, S3, S6. Threat model written in `ARCHITECTURE.md`; the seed phrase is no longer displayed; the unlock prompt says only what is true; an imported key shows its limits before it is stored | M | K1 | yes, with the default | done in code (sprint 4, awaiting review) with K1's default: `ARCHITECTURE.md` section 8; no seed phrase shown; unlock copy (sprint 2) and the privacy page say only what is true; an imported key shows its chain limits, or the user accepts they are not known or that it has none, before it is stored; no path registers an unscoped key; the phrase is kept in no state after setup. A passphrase or non-extractable key waits on K1 |
| D2 | Security headers and third parties | FC-15 | Content-Security-Policy, nosniff and Referrer-Policy in the nginx example; a CSP meta tag in the IPFS build; fonts self-hosted; `verify:ipfs` checks the tag | S | none | yes | in progress: nginx headers and report-only CSP in PR #43; IPFS meta CSP, self-hosted fonts and the verify:ipfs check remain (sprint 13) |
| D3 | Remove Google Drive and legacy code | FC-03, 15 | Google Drive key backup removed (hooks, provider wiring, env keys); unreachable files, unused dependencies, the empty i18n setup and stray `console.log` calls removed; bundle size recorded before and after | M | none | yes | todo |
| D4 | Exit screen | FC-16 | Reachable with the gateway down; builds the exit from archive data checked against the chain; explains `exitGate` refusals and disputed holds in plain words; drilled on a halted testnet | L | PR #33 (done, merged 2026-11-19: `exitGate`, `EXIT_REFUSALS`, the disputed hold; the venue service reads `exitStatus()` since sprint 10); a halted testnet drill | design now | blocked (venue: a halted testnet) |
| D5 | Independent hosting qualification | FC-15 | Same CID on two independently run origins; the journey run on both; results recorded | M | Ajeesh's infra | no | blocked (Ajeesh) |
| D6 | Every guard in CI | all | CI runs `yarn guards`, including the new inline-copy and chain-literal guards | S | none | yes | in progress (sprint 1): CI runs `yarn guards`; sprint 2 added the inline-copy guard in warn mode (fails from sprint 7); the chain-literal guard does not exist yet |

## Epic E: mainnet readiness

The sprints that take these stories, and the outside dependencies (X1 to X14)
they wait on, are in `MAINNET-RELEASE-PLAN.md`.

| ID | Story | FC | Acceptance criteria | Size | Depends on | Now | Status |
|---|---|---|---|---|---|---|---|
| E1 | Network profiles | FC-15 | A build is made for one network (testnet or mainnet), which sets chain, venue, genesis, token and indexer settings together. A guard fails a mainnet build that carries the testnet genesis, a loopback endpoint, the faucet, dev accounts or "Test tokens" navigation. Chain name and token from the profile | S | none to build; mainnet values need X1, X2, X4 | yes | todo |
| E2 | Mainnet indexer wired | FC-09 | The app reads the mainnet indexer on `indexer1`; replies recorded from it pass the contract test; coverage states shown correctly on mainnet | S | X1, X4 | no | blocked (venue, Ajeesh) |
| E3 | Release engineering and hosting | FC-15 | Versions and a changelog; a tagged release builds reproducibly; the CID pinned on two independent nodes with DNSLink; the EC2 host serves the same build; a rehearsed one-step rollback; all documented in `deploy/` | M | Ajeesh's hosts | yes | todo |
| E4 | Operations: observability, status and runbook | FC-15 | Error reporting on for mainnet within the existing privacy rules, with a retention period; uptime checks for site, gateway, RPC and indexer with an owner for each alert; the status strip reads a status source; the maintenance switch rehearsed; a fallback RPC endpoint; rate limits and the sponsor float watched; an incident runbook before the beta | M | Ajeesh's monitoring | yes | todo |
| E5 | Security hardening | FC-03, FC-15 | An independent security review of the front end (key storage and K1, CSP, wallet flows, origin isolation, supply chain and licences) with every finding fixed or accepted in writing; a dependency audit in CI; no secret in the bundle | M | K1 | yes | todo |
| E6 | Legal and launch content | FC-14 | Terms, privacy and risk text for mainnet, reviewed by counsel; any region restrictions decided by Ajeesh implemented and tested; help and FAQ complete for launch | S | counsel, Ajeesh | partly | todo |
| E7 | Mainnet candidate, closed beta and launch | all | The mainnet build passes the journey with small real amounts; a two-week closed beta under D7's limits with a support channel and runbook; the go/no-go gates in `MAINNET-RELEASE-PLAN.md` section 5 signed | M | X1 to X4 | no | blocked (venue) |

## Rebase item

| ID | Story | Acceptance criteria | Depends on | Status |
|---|---|---|---|---|
| R1 | Adopt venue PR #33 | New testnet genesis in `.env.example` and fixtures; the 198-byte summary decoded wherever the app reads snapshots; claim panel shows a disputed hold in plain words; `INDEXER.md` and `ARCHITECTURE.md` 3.2 carry the real field names; all tests pass | PR #33 merged (done 2026-11-19) | done (sprint 10, awaiting review): the genesis came with PR #33's `.env.example` and no fixture outside `src/venue` carries one; the app outside `src/venue` reads `Snapshots` only through the runtime's metadata, so no decoder changed; History and the collect panel say statuses in words (`lib/wallet/transferStatus.ts`); the venue service reads `exitStatus()`; docs updated |

## Later (not sprinted)

FC-03 device renewal and raising a limit (`UX.md` 3.6, needs authoritative
per-key usage from the venue), FC-13 Convert (routed through USDT), FC-17 price alerts, FC-07 bridge handoff
and confirming the outbound bridge call with the venue and Hyperbridge, the
accessibility audit, the usability test (`UX.md` section 8), performance
budgets, closed beta.

## Frozen

New recovery features (lost-receipt evidence, portable files for more flows,
more node choices) are frozen until milestone M1 and story B1 are done. Bugs in
the existing recovery code are still fixed.
