# Sprints

**Start here when you pick up this repository.** The table says which sprint
branch is the latest, what it holds, and what comes next. Each sprint section
below says what was done, what was not, and why. Stories and acceptance
criteria are in `RELEASE-BACKLOG.md`; the finish line is `FEATURE-COMPLETION.md`.

## Current state

- Latest sprint branch: `sprint-00-handover`
- Based on: `main` at `3af42c4`
- Next: sprint 1, `sprint-01-journey-defects`
- Waiting on others: PR #33 merge (Ajeesh), Q3 testnet indexer (Ajeesh), Q4
  datafeed (Ajeesh), K1 and W1 decisions (Ajeesh), Q7, Q8, V3 and V8 (venue
  team). IDs are those in `HANDOVER.md` section 7 and `ROADMAP.md`

## How sprints work

1. One branch per sprint, `sprint-NN-<name>`. A new sprint starts from the
   latest branch named in "Current state", so merging them in order is clean.
   Once sprint N is merged into `main`, sprint N+1's pull request shows only its
   own changes. When `main` moves for another reason (a venue PR, PR #33),
   rebase the open sprint branches on it. A sprint that jumps the queue (10)
   starts from `main` and the others rebase on it. Until PR #33 merges, avoid
   changing how the app imports `src/venue/` so that rebase stays mechanical.
   The review's branch names (`fix/...`, `feat/...`) are superseded by these.
2. A sprint is done when `tsc` is clean, every test passes with `.env.example`
   sourced, `yarn guards` and `yarn build` pass, an independent review has been
   answered, and this file records the outcome.
3. A sprint that hits an outside dependency ships what it can, marks the rest
   **left**, and names who it waits on. It never fakes the missing part.
4. Every sprint updates this file: the table row, its own section, and
   "Current state" above.

## Plan

| # | Branch | Stories | FC | Size | Outside dependency | Status |
|---|---|---|---|---|---|---|
| 0 | `sprint-00-handover` | Handover, AI prompt, backlog, this plan, review | - | S | none | done |
| 1 | `sprint-01-journey-defects` | A1, D6 | 01, 11, 14 | 2 d | none | todo |
| 2 | `sprint-02-one-vocabulary` | A2 part 1: Funds, Add funds, Transfer, header, navigation, shared, `TERMS`; inline-copy guard warns | 08, 14 | 3 d | none | todo |
| 3 | `sprint-03-indexer-client` | B1 | 09 | 3 d | none (fixture); Q3 to go live | todo |
| 4 | `sprint-04-setup-one-screen` | A3, D1 | 03, 04 | 3 d | Q7; K1 (default applies); V3 for the sponsored path | todo |
| 5 | `sprint-05-get-a-wallet` | A4 | 04 | 2 d | W1 (default applies) | todo |
| 6 | `sprint-06-add-funds-in-place` | A5 | 05 | 3 d | none for this slice | todo |
| 7 | `sprint-07-history-v2` | B3, A2 part 2; inline-copy guard fails | 09, 14 | 3 d | none | todo |
| 8 | `sprint-08-send-to-wallet` | A6 without lost-reply resolution | 06 | 3 d | V8 to close FC-06 | todo |
| 9 | `sprint-09-funds-one-balance` | A7 without USD | 08 | 2 d | none | todo |
| M1 | | **Milestone: the beginner journey is usable end to end, about 14 actions. First internal walkthrough on the reset testnet** | | | | |
| 10 | `sprint-10-adopt-venue-pr33` | R1 (jumps the queue when PR #33 merges) | 09, 16 | 1 to 2 d | PR #33 | blocked |
| 11 | `sprint-11-indexer-transfers` | B2 | 09 | 2 d | Q3, venue handlers in the testnet indexer | todo |
| 12 | `sprint-12-demo-mode` | A9 demo half | 14 | 3 d | none | todo |
| 13 | `sprint-13-remove-legacy` | D3, D2 | 03, 15 | 2 d | none | todo |
| 14 | `sprint-14-advanced-form` | C1 | 12 | 2 d | none | todo |
| 15 | `sprint-15-advanced-controls` | C2 | 12 | 3 d | none | todo |
| 16 | `sprint-16-indexer-trades` | B4 | 09 | 3 d | PR #33, Q8 vector, Q3 | blocked |
| 17 | `sprint-17-home-markets` | A8, markets sort and movers | 11 | 3 d | 24-hour figures need B4 or Q4 | todo |
| 18 | `sprint-18-advanced-speed` | C3 | 12 | 3 d | none | todo |
| 19 | `sprint-19-exit-screen` | D4 | 16 | 3 d | PR #33, halted testnet drill | blocked |
| 20 | `sprint-20-help-usd-charts` | A9 help half, A7 USD, B5 | 14, 08, 10 | 3 d | Q4; B4 for ranges | todo |
| Q | qualification | D5, live-wallet evidence per FC row, accessibility, `UX.md` section 8 test, performance budget | 15, section 4 | 4 to 6 sprints | Ajeesh's infra, testers | todo |

Critical path for O1: sprint 3, then Q3 (a testnet indexer with the venue
handlers), then sprint 11, then PR #33 and an indexer that checks
`outcomes_root`, then sprint 16.

---

## Sprint 0: handover, backlog and plan

Branch `sprint-00-handover`, from `main` at `3af42c4`.

Done:

- `reviews/2026-11-18-full-review.md`: an independent review of the whole
  repository against O1, O2, O3 and rebrandability, with a state map, defects
  by file and line, the backlog and this sprint order.
- `HANDOVER.md`: the project summary for Vivek.
- `AI-ASSISTANT-PROMPT.md`: the prompt for an AI coding assistant.
- `RELEASE-BACKLOG.md` and this file.
- `README.md`, `ROADMAP.md`, `FEATURE-COMPLETION.md` and `CLAUDE.md` point at
  them; the learnings note in `CLAUDE.md` says what to do on a machine without
  Ajeesh's maintained copy.

Not done: nothing in code. The review did not see PR #33's diff; sprint 10
checks every statement about it.
