# Mainnet release plan

From `main` at `50521a3` (2026-11-25) to the Polkadex Orderbook front end live
on Polkadex mainnet. From 2026-11-28 the order of work and the status of
every item are in the GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1.
This document keeps the definition of the release, the outside dependencies
(the live register of them) and the gates. The milestones and sprints below are
the plan as of 2026-11-25: they say what each piece of work must prove. The
finish line for each feature is `FEATURE-COMPLETION.md`.

Testing and review match risk (`HANDOVER.md` section 7): each pull request
states its level, and MONEY work is strictly test-driven, with the failing run
and the mutation probes in its pull request.

---

## 1. What "released on mainnet" means

1. The app is served from our domain (AWS EC2, the hosting rule of 27 Oct
   recorded in the CTO team's `PORTFOLIO.md`; whether a CDN sits in front is
   decided in sprint 22) and from IPFS, both from the same reviewed build, with
   the same content hash, verified.
2. It talks to the venue on Polkadex mainnet: the `VenueSettlement` pallet in a
   mainnet runtime, and the venue's sequencer, verifiers, gateway and archive
   run for mainnet.
3. History comes from a mainnet indexer that reads the venue pallet and each
   snapshot's signed outcomes file (objective O1); no database of ours holds a
   record that exists nowhere else.
4. A first-time user can connect, set up, add funds, buy, see the result, see
   history and send funds back to their wallet without help (objective O2),
   measured by the usability test in `UX.md` section 8.
5. A seasoned trader has the Advanced terminal at the parity `PRODUCT.md`
   section 5 lists for launch (objective O3).
6. Every row in the launch scope below is **Implemented** in
   `FEATURE-COMPLETION.md` with recorded live evidence, and section 4's release
   qualification is done.

**Launch scope.** In: FC-01 to FC-06, FC-08 to FC-12, FC-14 to FC-16, and FC-07
(adding funds from another network) unless decision L1 says otherwise. After
launch: FC-13 (Convert through USDT) and FC-17 (price alerts). FC-03's renewal
and raise-limit screens are after launch but must ship before the first device
keys expire, 90 runtime windows after the beta starts.

**Decision L1 (Ajeesh): is the bridge in the launch scope?** Without FC-07 a
first-time user can only trade coins already on Polkadex mainnet, which most
will not have. Answered 2026-12-24 (#99): in scope, from Ethereum. USDT must be
ready for the launch; the other tokens follow as each one passes its tests.

## 2. Outside the front end: what mainnet waits for

These are not front-end sprints, but the release cannot happen without them.
Each has an owner and a question ID; the plan tracks them at every gate.

| # | Dependency | Owner | Blocks |
|---|---|---|---|
| X1 | The venue pallet in a mainnet runtime, staged on testnet first, enacted by referendum (Q2: the release after spec 393) | Venue team, governance | everything on mainnet |
| X2 | The mainnet venue deployed: sequencer, verifiers, gateway, archive and its IPFS mirror, with the markets and assets for launch (at least PDEX/USDT) | Venue team, Ajeesh (hosts) | sprint 26, beta |
| X3 | The fee asset pool on mainnet (the venue charges fees in the asset each side receives; the CTO team's `PORTFOLIO.md` notes no PDEX/USDT pool on mainnet yet) | Venue team, Ajeesh | sprint 26 |
| X4 | A testnet indexer with the venue handlers (Q3; its start block is V9), then the mainnet one on `indexer1` (the CTO team's `INFRA-HOSTS.md`), starting at the first mainnet block whose metadata has the pallet (Q2) | Ajeesh, venue team | sprints 11, 16, 26 |
| X5 | The outcomes file format and its test vector in this repository (Q8) | Venue team | sprint 16 |
| X6 | Sponsored setup deployed with its float and limits (V3, decision D8) | Venue team, treasury | the 2-prompt setup target |
| X7 | A recoverable withdrawal request-to-ID mapping (V8) | Venue team | closing FC-06 |
| X8 | The datafeed host for reference prices (Q4) | Ajeesh | USD estimates, sprint 20 |
| X9 | A halted testnet for the exit drill (FC-16) | Venue team | sprint 19, qualification |
| X10 | Decisions K1 (device key protection), W1 (wallets to recommend) and L1 (bridge at launch) | - | answered 2026-12-24 (#99) |
| X11 | The longest market list a device scope accepts (Q7) | Venue team | sprint 4 (default: every market with the same quote coin) |
| X12 | The exit wording and what a revoked hold means for the user (V10) | Venue team | sprints 8 and 19 |
| X13 | The mainnet runtime version's extrinsic format and metadata, checked against our `@polkadot/api` and the recommended wallets | Venue team, Ajeesh | sprint 26 |
| X14 | The gateway's rolling 24-hour block per market in the `ticker` stream: window, `complete`, open, high, low, volume in lots and quote units, trade count (issue #52; fields proposed there on 2026-11-25) | Venue team | sprint 17 (B6) |

## 3. Milestones

| Milestone | What is true at the end | Sprints | Size |
|---|---|---|---|
| **M1 Beginner journey** | The whole first-time journey works on the testnet at about 14 actions; a demo mode lets anyone try it; waiting trades are followed to the end | 4, 5, 6, 7, 8, 9, 12, 28 | about 21 days |
| **M2 History from the chain** | Transfers, trades and past orders come from the indexer with coverage shown; charts use covered data | 11, 16, 20 (charts part) | about 7 days, after X4 and X5 |
| **M3 Advanced parity** | The terminal is at launch parity; Home and Markets are at parity | 14, 15, 17, 18 | about 10 days |
| **M4 Safety and resilience** | Legacy code is gone, CSP is enforced, the exit screen works with the venue down, help and USD estimates are in, adding funds from another network is qualified | 13, 19, 20, 27 | about 11 days |
| **M5 Mainnet readiness** | A mainnet build exists, is hosted, observed, reviewed for security and covered by legal text | 21, 22, 23, 24, 25 | about 12 days |
| **Q Qualification** | Every launch-scope row has live evidence; accessibility, performance and usability pass | Q1 to Q4, 26 | about 17 days |
| **Beta and launch** | A closed beta on mainnet with small limits, then the public launch | B, L | 2 weeks of beta |

The front end's own work is about 78 engineer-days, before beta. The release date is set by
X1 and X2, which are not in this repository: the plan keeps the front end ready
ahead of them, so the venue's mainnet deployment is the only thing left to wait
for.

Order: M1 first, because the journey is the product. M2 runs as soon as X4 and
X5 land, in parallel with M1 if a second engineer is free. M3 and M4 follow M1.
M5 starts once M1 is done. Qualification starts on the testnet as soon as M1
and M2 are done, and repeats on the mainnet candidate.

## 4. Sprints

Each sprint was planned as one branch and one pull request, mergeable on its
own. "Done" means: the acceptance criteria below and any in the project item are met; the
red run, green run and mutation probes are in the pull request; tsc, every
test, `yarn guards` and `yarn build` pass; an independent review is answered;
the project item is moved, and the pull request and `FEATURE-COMPLETION.md`
record the outcome.

### M1 Beginner journey

**Sprint 4 - One-screen setup** (A3, D1; FC-03, FC-04; 3 days)
- Goal: a first-time user sets up this device on one review screen with one
  button, instead of a "trading account" step and four decisions.
- Must prove: the scope lists every market sharing the quote coin, never an
  empty list (empty means every market); limits are D7's, shown in that coin;
  "Change limits" opens today's form; no seed phrase on the done screen and a
  backup file offered instead; the unlock and setup copy say only what is true
  about key storage (K1 default); the user returns to the market they came from.
- Depends on: Q7 (longest market list; default applies), V3 for the sponsored
  path (the direct path ships without it), K1 (default applies).
- Exit: setup in at most 3 actions and 1 or 2 wallet prompts on the testnet.

**Sprint 5 - Get a wallet** (A4; FC-04; 2 days)
- Goal: a user with no wallet is told which to get and how, and comes back
  without a reload.
- Must prove: two recommended wallets with links (W1 default), three plain
  steps, "I have one now" re-checks; on a phone, links open each wallet's own
  browser; refused and reconnect cases.
- Exit: the no-wallet path is not a dead end on desktop or phone widths.

**Sprint 6 - Add funds in place** (A5; FC-05; 3 days)
- Goal: from Simple, adding the missing funds happens in a sheet over the
  trade, and the buy review opens again with the original amount.
- Must prove: the coin and shortfall are filled in; fee and what stays in the
  wallet are shown; "The network has it" and "Ready to trade" are separate
  moments; recovery panels collapse to one status line.
- Exit: buy with too little funds takes 2 more actions and 1 prompt.

**Sprint 7 - History v2** (B3, A2 part 2; FC-09, FC-14; 3 days)
- Goal: History in plain tabs, every row dated, coverage always stated, reading
  the indexer cache from sprint 3 when an indexer is configured.
- Must prove: Trades, Transfers and Waiting tabs; a coverage line in every state
  `coverageOf` returns; CSV of the requested range with dates, fees and totals;
  a failed read is never "none"; the inline-copy guard switches to fail mode
  at zero typed sentences.
- Exit: no screen types a sentence (`check-inline-copy` in fail mode).

**Sprint 8 - Send to wallet** (A6; FC-06; 3 days)
- Goal: one screen to send coins back to the wallet, now that the network pays
  withdrawals (ruling 74, PR #42).
- Must prove: coin, amount with Max, "Goes to: your wallet", one confirm; the
  request saved before sending; a tracker that survives reload; Collect only
  as the fallback, with its fee stated first; the ready panel no longer says
  both "nothing to do" and "confirm to collect" (follow-up from PR #42).
- Depends on: V8 to close FC-06 (the flow ships without lost-reply recovery).
- Exit: send to wallet in 3 actions and 1 prompt on the testnet.

**Sprint 9 - One-balance Funds** (A7 without USD; FC-08; 2 days)
- Goal: one row per coin with total, ready to trade and held amounts; the
  wallet amount on a second line with Add.
- Must prove: no "funding" or "trading account" words in rendered text; totals
  say when a part is unknown; mixed coins never summed (PR #42 kept).
- Exit: the two-panel Funds page is gone.

**Sprint 12 - Demo mode** (A9 demo half; FC-14; 3 days)
- Goal: a mock venue with its own pretend funds and realistic refusals, clearly
  labelled, for the usability test and for showing the product.
- Must prove: it cannot be mistaken for real funds (banner, separate storage,
  no wallet signing); refusals and lost replies happen as on the venue.
- Exit: the `UX.md` section 8 tasks can be run in demo mode.

**Sprint 28 - Waiting trades to the end** (FC-02; 2 days)
- Goal: a chosen-price trade is followed in Simple until it is done, part done,
  expired or cancelled, without opening Advanced.
- Must prove: outcomes read from the venue and, when sprint 16 lands, from the
  indexer; held amounts exact; a lost cancellation receipt resolved only from
  evidence, never guessed. This is the one recovery story unfrozen for launch.

### M2 History from the chain

**Sprint 11 - Transfers from the chain** (B2; FC-09; 2 days)
- Depends on: X4 (testnet indexer with venue handlers).
- Must prove: deposits and collected withdrawals from the indexer, merged with
  the gateway's in-flight items without duplicates; replies recorded from the
  live indexer replace the hand-written fixtures (closes the sprint 3 caveat).

**Sprint 16 - Trades and past orders from the signed files** (B4; FC-09; 3 days)
- Depends on: X4 and X5.
- Must prove: indexer trades and orders merged with the gateway's recent ones by
  the shared id; each row says whether a signed snapshot proves it yet;
  revoked snapshots' rows marked; the outcomes vector replayed in a test.
- Exit: objective O1 met on the testnet.

### M3 Advanced parity

**Sprint 14 - Order form essentials** (C1 remainder; FC-12; 2 days)
- Must prove: available balance, maker and taker rates, fee estimate, percent
  chips and slider with exact quantities, market search and favourites in the
  switcher. Tick and lot display already shipped in PR #41.

**Sprint 15 - Order controls** (C2 remainder; FC-12; 2 days)
- Must prove: "Place orders without review" off by default with a review sheet;
  market orders show an estimate from the book or go as a guarded IOC; "Nothing
  traded" and "We could not see what happened" are not success toasts
  (follow-up from PR #44); a reasonless venue `invalid` never shows its own
  sentence (follow-up from PR #41). Time in force, Post only and expiry shipped
  in PR #44.

**Sprint 17 - Home and Markets** (A8, B6; FC-11, FC-10, FC-12; 3 days)
- Must prove: Home with prices, a Buy card and, when connected, holdings and
  anything in flight; Markets sort and movers from covered data only. The
  gateway's 24-hour block (X14) mapped: change, volume, high and low on the
  trading bar, change and volume in the list, partial figures labelled,
  `null` kept unknown, a contract test against a recorded reply (issue #52).
- Depends on: X14 for the 24-hour figures; until then the one sentence from
  #53 stays. Sparklines need sprint 16 (indexer trades) or X8 (the datafeed);
  without them they are not drawn.

**Sprint 18 - Speed** (C3; FC-12; 3 days)
- Must prove: keyboard (B, S, Esc, Enter, arrows), book grouping by tick,
  side-by-side forms on wide screens, bottom tabs, cancel all across markets.

### M4 Safety and resilience

**Sprint 13 - Remove legacy, enforce headers** (D3, D2 remainder; FC-03, FC-15; 2 days)
- Must prove: Google Drive key backup, unreachable files, unused dependencies,
  the empty i18n setup and stray console logs gone, bundle size before and
  after recorded; a CSP meta tag in the IPFS build, self-hosted fonts,
  `verify:ipfs` checks the tag; the nginx CSP from PR #43 moves from
  report-only to enforcing with the deployment's hosts listed.

**Sprint 19 - Exit screen** (D4; FC-16; 3 days)
- Depends on: X9 for the drill.
- Must prove: reachable with the gateway down; builds the exit from archive data
  checked against the chain, through the `exitStatus` read from sprint 10;
  every `exitGate` refusal in plain words without promises.

**Sprint 20 - Help, USD estimates, longer charts** (A9 help, A7 USD, B5; FC-14, FC-08, FC-10; 3 days)
- Depends on: X8 for USD; sprint 16 for longer ranges.
- Must prove: help for each journey leg from the copy deck; USD estimates with
  source and age or "not known"; charts only where coverage is complete.

**Sprint 27 - Add from another network** (FC-07; 3 days; decision L1)
- Must prove: coin and amount carried from a trade's shortfall; source-network
  costs shown; approval and send reviewed; arrival tracked and resumable after
  reload; "arrived" kept apart from "ready to trade"; a staged route never
  reports a finished transfer; the outbound bridge call confirmed with the
  venue team and Hyperbridge before any mainnet use.

### M5 Mainnet readiness

**Sprint 21 - Network profiles** (E1; 2 days)
- Goal: a build is made for one network, and a mainnet build cannot carry
  testnet values.
- Must prove: a `NETWORK` profile (testnet or mainnet) that sets the chain,
  venue, genesis, token and indexer settings together; a guard that fails a
  mainnet build with the testnet genesis, a loopback endpoint, the faucet, dev
  accounts or "Test tokens" navigation; the chain name, symbol and SS58 prefix
  from the profile (PDEX, its decimals and prefix 88 on mainnet); assets,
  markets, decimals and existential deposits read from the chain, never typed;
  D7's limits expressed in the mainnet quote coin's units; everything the
  browser stores keyed by genesis, so testnet and mainnet never share drafts,
  keys or history on one origin.

**Sprint 22 - Release engineering and hosting** (E3; 3 days)
- Must prove: a version and changelog per release; a release tag builds the
  same bytes twice (reproducible); the IPFS CID is published and pinned on two
  independent nodes, with DNSLink; the EC2 host serves the same build through
  nginx from PR #43; a rollback is one documented command to the previous
  release; `deploy/` documents it all.

**Sprint 23 - Operations: observability, status and runbook** (E4; 3 days)
- Must prove: error reporting on for mainnet with the privacy rules already in
  `src/lib/telemetryPrivacy.ts`, and a stated retention period; uptime checks
  for the site, gateway, RPC and indexer, with an owner for each alert, using
  monitoring Ajeesh already runs (any paid service is his decision); the
  status strip reads a status source and says plainly when something is down;
  the maintenance switch (`src/lib/maintenance.ts`) rehearsed; a second RPC
  endpoint the app falls back to; rate limits and sponsor float watched;
  an incident runbook written before the beta, not during it.

**Sprint 24 - Security hardening** (E5; 3 days)
- Must prove: an independent security review of the front end (key storage and
  K1, CSP, wallet flows, origin isolation, supply chain including the
  `@aksumite/*` packages and their GPL-3.0 licence) with every finding fixed or
  accepted in writing; a dependency audit in CI; no secret in the bundle.

**Sprint 25 - Legal and launch content** (E6; 2 days)
- Must prove: terms, privacy and risk text updated for mainnet and reviewed by
  counsel; any region restrictions Ajeesh decides are implemented and tested;
  help and FAQ complete for launch; a notice for users of the old orderbook
  (the retired `ocex` app) saying where to go, agreed with Ajeesh.

### Qualification

**Q1 - Testnet journey qualification** (FC section 4.3; 4 days)
- Run the `e2e/` suite (PR #39) against the testnet on a schedule; record live
  wallet evidence for every `FEATURE-COMPLETION.md` row; fix what it finds.

**Q2 - Accessibility and performance** (FC section 4.2 and 4.4; 4 days)
- Keyboard and screen reader on every journey screen, focus return, touch
  targets, contrast, zoom, narrow layouts; record performance budgets (first
  paint, main chunk size, time to interactive on a mid-range phone) and meet
  them.

**Q3 - Usability test** (FC section 4.1; 4 days)
- Run `UX.md` section 8 with first-time users in demo mode and on the testnet;
  record time, mistakes and requests for help; fix what fails the pass criteria.

**Q4 - Independent hosting and exit drill** (D5, FC-15, FC-16; 3 days)
- The same CID on two independently run origins, the journey on both; the exit
  drill on a halted testnet (X9).

**Sprint 26 - Mainnet candidate** (2 days, after X1 to X4 and X13)
- Build the mainnet profile against the mainnet venue and indexer; run the
  journey with small real amounts; confirm the guard from sprint 21 passes;
  confirm our `@polkadot/api` decodes the mainnet runtime's blocks and
  extrinsics (PR #40 proved it on the testnet only) and that the app notices a
  runtime upgrade and asks for a reload; confirm the recommended wallets sign
  on mainnet with current metadata; record the release candidate's CID and
  configuration.

For runtime-upgrade qualification, start at a verified venue on the approved
testnet. Record the genesis, finalized block, runtime name, spec and transaction
versions, app commit/CID and wallet versions. During an operator-managed
upgrade, verify the live controls are replaced by the reload prompt, including
after reconnecting or returning from Help. Reload, verify the new runtime,
and reconcile earlier activity in History before attempting another action.
Record the testnet outcome with #82; the mainnet wallet and CID checks remain
separate. See the [observed public chain baseline](../e2e/README.md).

### Beta and launch

**B - Closed beta** (2 weeks)
- Mainnet, invited users, D7's limits or lower; a support channel and an
  incident runbook; daily review of errors and support requests; fixes go
  through the process their level asks for (`HANDOVER.md` section 7).

**L - Launch**
- The go/no-go checklist in section 5 signed by Ajeesh; the public announcement;
  the first week watched daily.

## 5. Gates

**Release candidate gate** (before sprint 26):
- Every launch-scope row (section 1) is Implemented in `FEATURE-COMPLETION.md`
  with live testnet evidence.
- Q1 to Q4 are done, with their records in the repository.
- No open finding from sprint 24 above "low".
- `main` passes CI, including `check-tdd` and the pull request checks.

**Go/no-go for the closed beta:**
- X1 to X4 are done and verified on mainnet.
- The mainnet candidate's journey passed with real funds.
- Monitoring and alerts are live and owned; the rollback has been rehearsed.
- Legal text is approved.

**Go/no-go for the public launch:**
- The beta ran its two weeks with no unresolved high-severity incident.
- Support requests from the beta are answered in the help text.
- Ajeesh signs off.

## 6. Keeping this plan true

Each piece of work moves its item in the GitHub Project, records what it did in
its pull request and updates its rows in `FEATURE-COMPLETION.md`. When a
dependency in section 2 changes, update the table here and `ROADMAP.md`. A
change of scope is a product decision, recorded in `PRODUCT.md` and here.
