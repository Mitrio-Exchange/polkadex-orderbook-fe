# Orderbook front-end status (for the Group CTO)

## 2026-12-06 - Iteration 9 started
PR #114 merged at 41a4b99. Iteration 9 continues P0 #56 on the bridge. The preview shows both routes and fees without a wallet. After a live send, the screen reports the source request and tells the trader where to check for arrival. Wallet declines, unknown outcomes and unread fee balances have distinct wording. #57 still needs real-wallet and deployed-link checks. Mainnet bridge qualification is tracked by #91. Decisions #99 and #103 remain with the CEO.

## 2026-12-06 - Iteration 8 started
PR #113 merged. Iteration 8 takes independent P0 work from #56. Trade notices now distinguish the size requested from the exact amount traded and explain whether the rest is waiting or was cancelled. The transfer notice builders use the same status text as History. #57 remains open for deployed wallet links, real wallet runs and independent review. Release Sprint 06 waits on #57. CEO decisions #99 and #103 are pending.

## 2026-12-06 - Iteration 7 started
PR #112 merged. P0 #57 continues in Iteration 7. The wallet chooser can retry an empty wallet on the same market and preserve the draft. A simulated SubWallet bridge covers refusal and retry. Actual desktop and phone checks, deployed app-opening links and independent review remain open. Release Sprint 06 waits on #57. Decisions #99 and #103 remain with the CEO.

## 2026-12-06 - Iteration 6 started
PR #111 merged. Iteration 6 carries P0 #57 forward. A Simple buy or sell draft can move to a second browser through a market link and a local file. Chrome tests cover both buy and sell amounts beyond JavaScript's safe integer range. Deployed wallet links, real desktop and phone runs, and independent review remain open. Release Sprint 06 still waits on #57.

## 2026-12-06 - Iteration 5 started
PR #110 merged and #102 is Done. Iteration 5 carries #57 forward. A browser test now exercises Nova discovery, permission refusal and retry through the shipped account provider with a simulated wallet. Deployed mobile links, cross-browser drafts, real wallet qualification and independent review are still open. Release Sprint 06 waits on #57.

## 2026-12-06 - Iteration 4 started
PR #109 merged. Iteration 4 began early with #102. The Advanced form keeps its input corrections, hides internal diagnostics and describes uncertain and unfilled orders accurately. History explains that collecting coins yourself is optional and carries a fee.
All three review findings have test-first evidence and await independent review. Wallet qualification and draft handoff remain open under #57 in Iteration 3. Decisions #99 and #103 remain with the CEO.

## 2026-12-06 - Iteration 3 started
PRs #107 and #108 merged. Iteration 2's layout items are Done. Iteration 3 began early with P0 #57 (release Sprint 05). Its first change checks whether a detected wallet is ready before offering or requesting a connection.
The sprint item remains in progress. Mobile links need deployment qualification and the draft handoff needs real wallet-browser runs. Independent review is pending. Decisions #99 and #103 remain with the CEO. No new deadline falls within the next 14 days.

## 2026-12-06 - Sprint TDD enforcement in review
The standing sprint rule requires a regression test before each behavior change, a passing run and a caught mutation. The proposed CI change verifies red checkpoints in Git and checks the PR evidence. Sprint closeout requires evidence for every delivered behavior. Independent review is pending. Main is unprotected. The merge-control decision remains tracked in #103. No deadline was set for that decision.

Newest first, dated, under 40 lines. Repo: Mitrio-Exchange/polkadex-orderbook-fe. Engineering record: docs/SPRINTS.md (status), docs/HANDOVER.md, docs/RELEASE-BACKLOG.md (frozen). Older entries: git history of this file.

## 2026-12-06 (Orderbook FE) - Iteration 2 layout in review
Prepared #100 and #101 for review. The header fits on one tablet row, and the market summary fits at 320px and 390px with enlarged text. The browser suite covers signed-in and signed-out header layouts and the absent daily figures. The sprint record has the failing measurements and mutation results.
The changes await independent review and merge. Issue #52 still needs X14 from the venue team. Decisions #99 and #103 remain with the CEO. The Project schedules this iteration for December 11-24.

## 2026-12-04 (Orderbook FE) migrated into the repository; state as of the 2026-11-28 entry
Shipped: sprints 0 to 4 and #48, #49, #51, #53, #54 are merged; the docs now point at the GitHub Project (5310cd6, merged). In progress: sprint 5 (Get a wallet); fix for the #53 "none" sentence at 390 px and 320 px (tracked as #101); follow-up PR for the tablet header and phone logo (layout contributor, #100). Blocked on others: X14 gateway 24h block (venue team; #52 stays open until it ships); mainnet critical path outside this repo: X1 venue pallet in a mainnet runtime, X2 mainnet venue, X3 fee pool, X4 indexers. Decisions waiting on the CEO: L1 (bridge in mainnet launch scope, default yes), K1 and W1 on defaults, GitHub Team (#103), L1 K1 W1 as #99. Deadlines in the next 14 days: none stated. The repo still shows A3, D1, B1, R1 as "awaiting review" (fix with sprint 5).

## 2026-11-28 (Orderbook FE)
The backlog and iterations are now managed centrally in the GitHub Project https://github.com/orgs/Mitrio-Exchange/projects/1 (being populated); it is the source of truth. Repo docs re-pointed (instruction files, HANDOVER, AI prompt, README, plan); RELEASE-BACKLOG.md and the SPRINTS.md plan table frozen; independently reviewed. Branch project-docs (5310cd6, on main 92b8ae1). #48 merged (92b8ae1). #54 merged (issue triage). #48 (layout contributor): re-reviewed and APPROVED with follow-ups; CI green. Ours from it: the #53 "none" sentence (shrink-0) takes its own row at 390 px and scrolls 19 px sideways at 320 px / 200% text; fix pending. Decided by the CEO, posted on #48: tablet header keeps one row ("Add funds" hidden below lg); on phones the logo loses its wordmark and the top bar is sticky only from md. Both go in a follow-up PR by the layout contributor. #52 kept open until the venue ships X14. A one-file product backlog snapshot was shared with the CEO.
