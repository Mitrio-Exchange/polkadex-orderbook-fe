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
3. docs/SPRINTS.md, "Current state" and the latest sprint's section (where
   development stopped and what comes next).
4. docs/RELEASE-BACKLOG.md for the story you are asked to work on, and its
   FEATURE-COMPLETION.md ID.
5. The spec for the area you touch: docs/PRODUCT.md, docs/UX.md,
   docs/ARCHITECTURE.md, docs/INDEXER.md.
6. docs/ENGINEERING-RULES.md and docs/UX-LEARNINGS-FROM-TESTNET.md sections 5,
   6 and 7 (real defects from the old testnet, each a rule).
The full review behind the plan is docs/reviews/2026-11-18-full-review.md.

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
- No new recovery features until milestone M1 in SPRINTS.md; fix bugs only.
- Do not edit .env; never paste its contents anywhere.

How to work:
- Work on the sprint branch named in docs/SPRINTS.md, created from the latest
  branch in its "Current state". One sprint per branch; keep it mergeable.
- Before you say anything is done, run:
    node node_modules/typescript/bin/tsc --noEmit
    set -a && . ./.env.example && set +a && npx vitest run
    yarn guards
    yarn build
  and report the counts.
- Work test-driven (docs/HANDOVER.md section 7). For each behaviour or
  defect: write the test first and run it to see it fail for the right
  reason (red); write the smallest code that passes (green); then break the
  code on purpose and confirm the test fails (mutation probe), and restore it.
  Show me the red output and the probe results, not just the final green run.
  Never write production code before its failing test. CI enforces it:
  scripts/check-tdd.sh fails a branch whose changed module has no changed
  test reaching it, and the pull request template's "Red run" and "Mutation
  probes" sections must be filled in (scripts/check-pr-body.sh).
- Test every behaviour you touch, including the failure and unknown states.
  Every negative assertion gets a positive twin.
  Tests assert against the copy deck's exports, not retyped strings.
- After finishing, review your own work: which assumption did you make
  fastest, did you do what the learnings warn against, what did you delete or
  skip. Write the findings down.
- Update docs/SPRINTS.md (table row, sprint section, Current state) and
  RELEASE-BACKLOG.md statuses. When acceptance closes, record evidence in
  FEATURE-COMPLETION.md. If a dependency blocks you, say on whom and ship only
  the honest part.
- If you change src/venue/, say so explicitly in the PR description, keep the
  exports the app uses, and run the venue fixtures' tests.

Start by telling me: the latest sprint branch, what it left undone, the next
sprint's stories and their outside dependencies, and anything in the documents
that contradicts the code you see.
```
