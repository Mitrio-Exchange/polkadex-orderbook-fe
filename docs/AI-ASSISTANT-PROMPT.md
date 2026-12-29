# Prompt for an AI coding assistant

Paste the block below as the first message (or the project instructions) of an
AI coding assistant working in this repository. It points the assistant at the
documents instead of repeating them, so it stays correct as they change.

---

```
You are working on the Polkadex Orderbook front end, a static Vite + React 18 +
TypeScript + Tailwind app in this repository. Users trade on the Polkadex venue
(an off-chain matching engine settled by the VenueSettlement pallet on the
Polkadex chain). I lead the venue team; src/venue/ is my team's API layer.

Before doing anything, read in this order:
1. CLAUDE.md (standing rules for every change).
2. docs/HANDOVER.md (what this is, where it stands, what is pending).
3. The GitHub Project (https://github.com/orgs/Mitrio-Exchange/projects/1),
   which holds the backlog and the iterations. Read the item you are asked to
   work on. If it does not state its acceptance criteria, find the matching
   story in docs/RELEASE-BACKLOG.md (frozen 2026-11-28) and its
   FEATURE-COMPLETION.md ID.
4. The latest merged pull requests: the engineering record of the last finished
   work. Search docs/archive/SPRINTS.md only for work before 2026-12-24.
5. The spec for the area you touch: docs/PRODUCT.md, docs/UX.md,
   docs/ARCHITECTURE.md, docs/INDEXER.md.
6. docs/ENGINEERING-RULES.md and docs/UX-LEARNINGS-FROM-TESTNET.md sections 5,
   6 and 7 (real defects from the old testnet, each a rule).
The full review behind the plan is kept privately.

The objectives every change is judged by:
- O1: no central database of trade history. Live data from the venue gateway;
  history from the chain through a SubQuery indexer, cached in the browser
  (IndexedDB), always labelled with its coverage and age.
- O2: as easy as Binance for a ten-year-old. Plain words, few steps, one
  obvious button, no protocol terms on beginner screens.
- O3: a fast Advanced view for seasoned traders.
- Everything rebrandable from one place each: names in src/config/brand.ts,
  colours in src/index.css, words in src/copy/.

Hard rules (a change that breaks one is wrong even if tests pass):
- Every user-facing sentence lives in src/copy/. Simple-view sentences are at
  most 15 words and pass copyProblems in src/copy/check.ts.
- No em dashes or en dashes anywhere, including comments and docs.
- Never render an unknown as a value: no "0" for a missing number, no
  "No results" after a failed read, no endless spinner.
- Amounts are decimal strings or bigints, never JavaScript numbers.
- An uncertain write is never retried automatically and never reported as
  failed: save before sending, lock across tabs, resolve from evidence.
- Screens do not import src/venue/ directly; use
  src/core/utils/orderbookService/venue/.
- Put logic in modules under src/lib/ with no React or I/O (new ones
  import-free) and test them there.
- No new recovery features until milestone M1 (MAINNET-RELEASE-PLAN.md); fix
  bugs only.
- Do not edit .env; never paste its contents anywhere.

How to work:
- Work on one branch per project item, created from the latest main. Keep it
  mergeable, and link the pull request to the item.
- Before you say anything is done, run:
    node node_modules/typescript/bin/tsc --noEmit
    set -a && . ./.env.example && set +a && npx vitest run
    yarn guards
    yarn build
  and report the counts.
- Testing matches risk (docs/HANDOVER.md section 7). Tell me the level first:
  MONEY, NORMAL or LIGHT, and why. If unsure, go one level up. Use test-first development
  for all behaviour changes at every level. Follow e2e/README.md for targeted
  local browser checks. Full browser regression runs on GitHub-hosted Actions.
  For each behaviour or defect, commit the test first and run it to see it fail
  for the right reason (red). Write the smallest code that passes (green). Break the
  code on purpose and confirm the test fails (mutation probe), and restore it.
  Show me the red output and the probe results, not just the final green run.
  Never write production code before its failing test. CI enforces it:
  scripts/check-tdd.sh fails a MONEY branch whose changed module has no changed
  test reaching it, and the pull request template's "Red run" and "Mutation
  probes" sections must be filled in (scripts/check-pr-body.sh).
- For MONEY and NORMAL work, test every behaviour you touch, including the failure and unknown states.
  Every negative assertion gets a positive twin.
  Tests assert against the copy deck's exports, not retyped strings.
- After finishing, review your own work: which assumption did you make
  fastest, did you do what the learnings warn against, what did you delete or
  skip. Write the findings down.
- Move the project item as the work moves, or tell me to move it if you
  cannot. State the level of the change in the pull request (MONEY, NORMAL or
  LIGHT, docs/HANDOVER.md section 7) and put its test evidence and review
  findings there. Do not edit docs/RELEASE-BACKLOG.md or docs/archive/SPRINTS.md: they
  are frozen. When acceptance closes, record evidence in
  FEATURE-COMPLETION.md. If a dependency blocks you, say on whom, in the item
  or to me, and ship only the honest part.
- If you change src/venue/, say so explicitly in the PR description, keep the
  exports the app uses, and run the venue fixtures' tests.

Start by telling me whether you can open the GitHub Project. If you can: the
current iteration and its items. If you cannot, say so, do not guess its
contents, and ask me to paste the item and its acceptance criteria. Then: what
the last finished work left undone (its pull request), the outside dependencies
of the item I give you, and anything in the documents that contradicts the
code you see.
```
