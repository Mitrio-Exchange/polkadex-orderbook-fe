# Handover: Polkadex Orderbook front end

For Vivek, and for anyone else who picks up this repository. Written 2026-11-18
from `main` at `3af42c4`, after a full independent review
(kept privately). Sections 2, 4, 5 and 7 updated
2026-11-19 in sprint 10, after venue PR #33 merged (`main` at `31f96ac`). The
header and sections 5, 6 and 10 updated 2026-11-28, when planning moved to the
GitHub Project.

Read this first. What to work on next, and the status of every item, is in the
GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1 (from
2026-11-28). Each pull request is the engineering record of its work; before
2026-12-24 that was `archive/SPRINTS.md`, which is frozen.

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
   in the browser. The client and cache exist (sprint 3); no screen reads them yet.
5. The trading key on each device is a limited proxy key. It can trade but can
   never move funds out; withdrawals are signed by the user's wallet. Decision
   D7 sets the target limits (USDT markets, 1,000 USDT a trade, 5,000 USDT a
   rolling window, 90 windows). Since sprint 4 setup grants every market with
   the same quote coin (capped at 32 until Q7); renewal and raising a limit are
   not built yet.

## 2. The three objectives (from the CEO, 2026-10-29)

| | Objective | Where it is specified | Where it stands |
|---|---|---|---|
| O1 | No central database of trade history. Trades are proven on chain; the indexer is a rebuildable cache; the browser keeps its own copy | `ARCHITECTURE.md` 3 and 4, `INDEXER.md` | Design agreed (decision D1). Venue side: `snapshots/<id>/outcomes.scale` and `outcomes_root` in the 198-byte snapshot summary, in venue PR #33 (merged 2026-11-19; `INDEXER.md` section 1). Still missing: its test vector in this repository (Q8). Front-end code: the indexer client and browser cache are built against hand-written fixtures (sprint 3); no screen reads them yet |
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
  indexer client   src/lib/indexer        (built in sprint 3; History reads it from sprint 7)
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
| Exit when the venue is down (FC-16) | Direct hosted `/exit` and static `#/exit` paths check the finalized halt and disputes, verify the ledger, review the fee and wait for the matching payment event. X9 still requires a real halted testnet drill (#73). |
| Indexer and browser cache | `src/lib/indexer` (sprint 3): client, cache, coverage states and the trade merge, tested against hand-written fixtures. Not wired to History (sprint 7) and not run against a live indexer (Q3) |

The review lists every defect with file and line. The ones to know about before
you touch anything:

- **Device scope** lists every market with the same quote coin since sprint 4
  (`src/lib/account/deviceScope.ts`); the venue team should confirm the longest
  list `ProxyScope.markets` accepts (Q7; the app caps it at 32). Careful: an
  **empty** list means every market with no quote restriction, so
  `buildDeviceScope` throws on it and the review blocks its button while the
  market list is not loaded.
- **Device keys are stored with an empty password.** D7's limits are the real
  protection, and since sprint 4 `ARCHITECTURE.md` section 8 says so and no
  copy claims otherwise. A passphrase or a non-extractable key waits on K1
  (section 8).
- Iteration 13 adds an enforcing nginx response header, a checked IPFS meta
  policy and local fonts. The wallet provider uses local encrypted backups.
- **`num()` in `src/lib/format.ts` turns unknowns into "0"**. Do not use it for
  anything that can be missing. Sprint 1 fixes it.

## 5. The plan from here

The whole road to mainnet, with its gates and outside dependencies, is
`MAINNET-RELEASE-PLAN.md`. The summary below is how it started.

From 2026-11-28 the backlog and the iterations are managed in the GitHub
Project https://github.com/orgs/Mitrio-Exchange/projects/1. `RELEASE-BACKLOG.md` (the
epics and stories with acceptance criteria and their `FEATURE-COMPLETION.md`
IDs) and the plan table in `archive/SPRINTS.md` are frozen as of that day. In short:

1. **Sprints 1 to 9 (milestone M1): the beginner journey works end to end.**
   Defects and guards, one vocabulary, the indexer client against a fixture,
   one-screen setup, Get a wallet, add funds in place, History v2, Send to
   wallet, one-balance Funds.
2. **Sprint 10 adopted venue PR #33** (merged 2026-11-19), ahead of sprint 3:
   the order is now 0, 1, 2, 10, 3, 4 and on, merged in that order.
3. **Sprints 11 and 16 finish O1** (transfers, then trades and past orders
   from the signed files) once the testnet indexer exists (question Q3). PR
   #33 is in; sprint 16 also needs its test vector (Q8).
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

- Work comes from the GitHub Project (https://github.com/orgs/Mitrio-Exchange/projects/1):
  one branch per item, from the latest `main`. Link the pull request to its item and move the item as the
  work moves. When `main` moves, merge it into the open branches before
  merging them.
- For the automated frontend backlog iterations, Ajeesh has authorized merging
  reviewed frontend PRs. Before opening each PR, set its level (section 7) and
  review the full diff against the latest main, the issue acceptance criteria,
  the affected user flows and the tests. Then the level's reviewer reads it: a
  Fable agent for MONEY, a Sonnet agent that did not write the code for NORMAL.
  There is one fix round, and a second only for a blocker or a high finding.
  Other findings are fixed in that round or go to the backlog. Record findings,
  fixes, checks and remaining limits in the PR. Merge the exact passing head through normal
  repository protections, preserve the test-first commits, verify the merge and
  start the next actionable item. Continue until the backlog acceptance
  criteria have evidence. Record independent reviews and operator or human
  qualifications separately. Deployment and account changes retain their
  existing approval requirements.
- Ajeesh reviews and merges work outside these automated frontend iterations.
  Venue API changes stay in your PRs to this repository under `src/venue/`
  (ask V2).
- Test evidence goes in the PR only: what was done and not done, and what its
  level asks for. Work that closes acceptance also updates
  `FEATURE-COMPLETION.md` with evidence. The next person picks up the pieces
  from the project's current iteration and the latest merged PRs.
- Work with agents: one agent call is one deliverable, under 200,000 tokens, and
  anything larger is split. Sonnet by default, Opus only for MONEY work, and
  Fable for MONEY review, integration merges, releases, and UX or UI design. Give
  each a short brief with exact file paths; it searches long files and does not
  read them whole.
- Work is done when: `tsc` is clean, the full test suite passes once at the end
  locally for unit and tooling tests and on GitHub-hosted Actions for browser regression, `yarn guards` passes, `yarn build` succeeds, the
  review its level asks for has been answered, the PR says what was done and
  what was not, and the project item is moved. For LIGHT work, someone also
  looked at the screen at desktop and phone width.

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

## 7. Testing and review match risk

Use test-first development for every behaviour change, including UI and tooling.
Risk determines the review level. The highest level a change touches sets the level of the whole pull
request. Judge by what the code does, not by its folder or size. If unsure, go
one level up.

| Level | What it is | Tests | Review |
|---|---|---|---|
| MONEY | Anything that builds, signs, submits or interprets a transaction. Amounts, balances, fees, prices, limits. Keys, wallets, sessions, login. Bridge. Order handling. Data migrations. Release, deploy, CI and security checks | Strictly test-driven, as below, with failure and race cases | A separate Fable agent |
| NORMAL | Other features, data display, server reads, navigation, state | Commit failing tests for the main behaviour and likely failures first | One, by a Sonnet agent that did not write the code |
| LIGHT | Copy, styles, docs, images, and the markup or class names of a `.tsx` file | Test visible behaviour changes first and inspect affected screens at desktop and phone width | The author's own look at the diff |

Every pull request states its level and a one-line reason:
`Level: NORMAL - the list shows one more column of server data`. The reviewer
can raise it. Existing tests stay, whatever the level: never delete, skip or
weaken one to get a change through. A real removal has a line for each file in a
commit message, `Test-removed: e2e/tests/40-old.spec.ts - the page it tested is
gone`. The check prints it for the reviewer, and for a file on the MONEY list the
Fable reviewer must accept it. Moving a test unchanged is fine. Run the affected
tests while you work. Before opening a PR, run the full local unit and tooling
suites, both typechecks, guards and build. Run targeted local browser tests and
visual checks using [the browser runner](../e2e/README.md). On macOS the cache
is `~/Library/Caches/ms-playwright`. Never install or run a browser from a
temporary directory. Full browser regression runs on GitHub-hosted Actions.
Verify the layout, wallet-draft, IPFS and maintenance steps and all required
checks on the exact PR head before merging. A partial run is insufficient.
Keep Jamf enabled. Handle alerts privately with Security as described in
the browser guide. Venue qualification remains a separate authorised exercise.

**All behaviour changes are strictly test-driven:** no production code is written
without a test that failed first. It is how increments 3 to 32 were built
(their write-ups record the red runs, for example `UX-IMPLEMENTATION-23.md`
and `-25.md`), and it is how your team's PR #33 was checked (five mutation
probes, all caught). The loop:

1. **Red first.** Write the test for the behaviour, or for the defect, before
   the code, and run it to see it fail for the right reason: the missing module,
   the wrong value, the defect reproduced. A test never seen failing is not yet
   evidence. Record the red run in the PR (command and failure).
2. **Green.** Write the smallest code that makes it pass, then run the full
   local non-browser suite with `.env.example` sourced. Run targeted browser checks locally.
3. **Prove the test bites (mutation probe).** Break the code on purpose (zero a
   quantity, flip a comparison, drop a check), confirm the test fails, restore
   it. Record the probes and their result. A test that still passes against
   broken code is deleted or rewritten.
4. **Refactor** with the suite green, then run `tsc`, `yarn guards` and
   `yarn build`.

What the tests must look like, for MONEY and NORMAL work:

- **Logic lives in import-free modules** under `src/lib/` (no React, no I/O),
  tested without a renderer. Screens get rendered tests for what the user sees
  and does, including the failure, unknown and empty states.
- **Every negative assertion has a positive twin** ("the Copy button is absent
  when the address is unknown" is paired with "present when it is known"), so
  the test cannot pass because nothing rendered.
- **Assert against the copy deck's exports**, never retyped sentences, so a
  wording change cannot silently pass or fail a test.
- **Wire formats are pinned by vectors.** Your fixtures in `src/venue/fixtures`
  replay byte for byte; the indexer's fixtures are hand-written from
  `INDEXER.md` until a live indexer can be recorded (Q3), and say so.
- **Never test only the happy path.** Lost replies, refusals, a second tab, a
  wrong chain and an unreadable value each get a case.

### 7.1 How it is enforced

A machine checks what it can see; the reviewer checks the rest.

| Check | Where | Fails when |
|---|---|---|
| `scripts/moneyPaths.mjs` | read by the checks below | It is the list of files whose changes are MONEY whatever the PR says. The list of the target branch counts too. Add a file to it when it does MONEY work. `yarn test:scripts` fails when a file that signs, submits, follows a transaction or works out an amount is missing |
| `scripts/check-tdd.sh` (part of `yarn guards`) | locally, including work not yet committed, and in CI on pull requests against the base | MONEY: a module under `src/` (`.ts`, `.tsx`, `.js`, `.jsx`) changed and the branch added no real test line that reaches it: in its own `x.test.ts`, or in a test that imports it within two imports. A blank line, a renamed test or an `import type` does not count. `src/copy`, `*.d.ts`, fixtures and test setup are covered by other checks. NORMAL: the branch added no test that reaches a changed module, and no browser test. LIGHT covers words and looks only (`scripts/lightChange.mjs`): a changed `.ts` file outside `src/copy`, or a change to what a `.tsx` file imports, decides, calls, handles or limits, is checked as NORMAL. Every level (`scripts/keptTests.mjs`): the branch deletes a test, adds a skip, only, todo or fixme, or leaves a test with fewer assertions, without a `Test-removed` line. In CI a missing base fails rather than passing; a push to `main` was checked as its pull request |
| `scripts/check-pr-body.sh` | CI, on pull requests, and again when the description is edited | the description has no `Level:` line with a reason. MONEY: it lacks observed results under Red run, Green run or Mutation probes, claims docs only despite a non-document change, or is missing the TDD-red rows described below. NORMAL: it lacks the Green run (`.github/pull_request_template.md`) |
| `scripts/check-agent-docs.sh` (part of `yarn guards`) | locally and in CI | `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.github/copilot-instructions.md` or `.cursor/rules/tdd.mdc` lacks the three levels, or its rule block differs from `CLAUDE.md`'s, or `CLAUDE.md` has it below line 40, or the Cursor rule is not always applied. Each coding agent reads only some of these files |
| `scripts/ux-check.mjs` (part of `yarn guards`) | locally, including work not yet committed, and in CI on pull requests | a line the branch adds clearly breaks `docs/UX-RULES.md`: every property in a transition, a gradient, a fixed colour, a z-index of 1000 or more, a focus outline removed, text under 12 px, the browser's own dialog, a script from another site, or words that push people. `ux-ok: <reason>` in a comment is an exception. It only reports until the date in `scripts/ux-check.config.mjs` |
| `yarn test:scripts` | CI | the three checks above stop catching what their own tests say they catch |
| Review | MONEY and NORMAL pull requests | the level is too low, the red run is not the right failure, a probe was not really caught, or a test would pass with wrong code |

A pull request without a readable level is checked as MONEY. To run the guards on
a branch that has no pull request yet, give the line yourself:
`PR_BODY="Level: LIGHT - only the words changed" yarn guards`.

A change that truly needs no new test, such as a rename or a module moved with
its test, says so in a commit message of the branch, naming the file and the
reason: `TDD-exempt: src/lib/math/add.ts - rename only, add.test.ts covers it
unchanged`. A layout-only change (CSS classes, no logic), which jsdom cannot
measure, may be exempt too when an e2e spec measures it: the reason names the
spec, and its failing run against the old code is the red run (PR #48). One
line per file, with a reason of ten characters or more. The reviewer judges
every exemption. It frees a file from `check-tdd` only: MONEY work still needs
the rows below. A MONEY pull request that changes documents only writes "No code
changed (docs only)." in the red and mutation sections.

For each changed behavior, commit the failing regression before
implementing the fix. Keep both commits on the review branch. Put the failing
assertion or observed value, the passing command and the deliberate break in the
pull request. Use one evidence line per implementation path for that behavior,
under "Red run":

```text
- TDD-red: <red commit SHA> | <regression test path> | <implementation path>
```

For MONEY changes CI reads these lines from the description and checks them against the PR's base
and head SHAs. After a rebase, write the new red commit into them.
It verifies a branch commit added lines to the named unit or browser test, that
the test is still present, and that the named implementation changed later.
It requires this evidence for executable source and styles under `src/` and
`scripts/`, and for every file under `deploy/` except a `.md` file and what is in
`deploy/tests/`, including deletions and layout changes. It recognizes
byte-identical moves, but not under `deploy/`, where a new name is a change. It
omits test files, fixtures, test setup and type declarations from the per-file
check. A change to a workflow under `.github/` is MONEY and has no row: the Fable
reviewer judges its evidence. CI verifies both sides of renames in a docs-only
declaration.

At sprint close, the reviewer lists every delivered behavior from the Project
items and the final diff, including changes to configuration and workflows.
Match each to the evidence its level asks for. Record
the number evidenced over the number delivered. Close the sprint only when
they match. For a sprint with no behavior changes, record that fact. The
reviewer checks that each failure came from the intended behavior and that
every claimed mutation was actually caught. Earlier sprints retain their
original evidence status.

Mutation testing by tool (Stryker) was tried on 2026-11-25 and left out: its
sandbox could not load the tests' `.env.example`, and in place it left mutated
source files behind after a crash. Manual probes, recorded in the pull request
and checked in review, are the rule until a tool runs safely here.

Honest note: sprints 1 to 3 wrote their tests alongside the code and closed
with full green runs and an independent review, but did not record red runs
or mutation probes in their notes. From sprint 4 until 2026-12-24 `archive/SPRINTS.md`
records them. Since then the pull requests of MONEY work do.

## 8. Decisions and answers we are waiting for

| # | Who | Question | Default if no answer |
|---|---|---|---|
| Q3 | Ajeesh | Testnet indexer host and URL, on the chain as reset on 17 Nov | Sprint 3 builds against a fixture; History says it shows the recent window |
| Q4 | Ajeesh | Datafeed host and URL (`orderbook-addons/crypto-data-gateway-be`) | No USD estimates; "not known" shown |
| K1 | - | Answered 2026-12-24 (#99): D7's limits stay, a person can also lock the key with a passkey or a password (#403), and beta release tags preset a lower total (#404) | - |
| W1 | - | Answered 2026-12-24 (#99): Talisman, SubWallet and polkadot.js on a computer, Nova Wallet and SubWallet on a phone | - |
| Q7 | Venue team | Longest `ProxyScope.markets` list the pallet accepts | List every market with the same quote coin; refuse to send an empty list |
| Q8 | Venue team | Partly answered by PR #33: the file is `snapshots/<id>/outcomes.scale`, `SCALE(Vec<OutcomeRecord>)` per the venue's `formats.md` section 10, checked against `outcomes_root`. Still needed: `formats.md` section 10 itself and the venue repository's `docs/outcomes-vectors.json` copied into `src/venue/fixtures` | Sprint 16 waits |
| V8 | Venue team | Recoverable mapping from a signed withdrawal request to its `withdrawal_id` | Send to wallet ships without lost-reply resolution; FC-06 stays open |
| V3 | Venue team | Sponsored setup deployed on the reset testnet (decision D8: the treasury pays first-time setup) | The user pays for setup in one wallet confirmation |
| V9 | Venue team | The block the venue pallet starts at on the reset testnet, for the indexer. Genesis and pallet name are answered by PR #33's `.env.example`: `0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7` (17 November, venue d36488f), `VenueSettlement` | Start the testnet indexer at the first block whose metadata has the pallet |
| V10 | Venue team | Confirm the plain words for `exitGate`'s refusals (`src/copy/exitStatus.ts`) and the disputed hold (`COLLECT.held`), drafted in sprint 10 from PR #33's `EXIT_REFUSALS` and ruling 82. And: what does a revoked send (`REVOKED: governance's recovery snapshot holds it`) mean for the user: is the same amount paid from the recovery snapshot, credited back, or decided case by case, and how does the app learn which? | Sprint 19 uses the draft; a revoked send says only that a safety check stopped it for now (`TRANSFER_STATUS.revoked`), no outcome |
| V11 | Venue team | Who wires `src/venue/chain.ts`, `claims.ts` and `exit.ts` into the service layer. PR #33 wired the dispute hold itself (the service's `chain.ts` and `funds.ts`); sprint 10 wired `exitRecord` (`exitStatus()`) | The front end does the rest, in sprints 8 and 19 |

## 9. Rules that will fail a PR here

`ENGINEERING-RULES.md` has the full list with the defect behind each. The ones
that bite most often:

1. Every user-facing sentence lives in `src/copy/`. Simple-view sentences are
   at most 15 words, short words, and pass `copyProblems` in `src/copy/check.ts`.
   Advanced-view decks may also use the Advanced word list (`ADVANCED_WORDS`),
   and only the decks `copy.test.ts` names as Advanced.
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
11. Run `yarn guards` before pushing; CI runs it too (from sprint 1).

## 10. Where to read more

| Question | Document |
|---|---|
| What are we building and why | `PRODUCT.md` |
| How should each screen look, move and talk | `UX.md` |
| Where does each figure come from | `ARCHITECTURE.md` |
| What must the indexer serve | `INDEXER.md` |
| What counts as done for each feature | `FEATURE-COMPLETION.md` |
| What is next | The GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1 |
| What did finished work do, test by test | Its pull request; before 2026-12-24 `archive/SPRINTS.md` |
| What did each past increment do and why | `UX-IMPLEMENTATION-03.md` to `-32.md` |
| What went wrong on the old testnet | `UX-LEARNINGS-FROM-TESTNET.md` (sections 5, 6 and 7 first) |
| How does the engine settle and stay verifiable | `MATCHING-ENGINE-WHITEPAPER.md` |
| How do I host it on IPFS | `IPFS.md` |
| The venue API layer | `src/venue/README.md` |
