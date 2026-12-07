# Orderbook front-end status (for the Group CTO)

2026-12-07, Iteration 18. PR #123 merged with both checks passing. P1 #69 adds keyboard trading, two wide-screen drafts, grouped depth, history/funds tabs and confirmed cross-market cancellation. Review and live FC-12 qualification remain open. History beyond the recent window depends on #64. CEO decisions #99 and #103 have no stated deadline.

2026-12-07, Iteration 17. PR #122 merged with both checks passing. P1 #61 adds Home for public prices, market selection, connected holdings and activity. Review and live qualification remain open. The venue ticker still lacks the daily data for P1 #52 (X14). CEO decisions #99 and #103 remain open.

2026-12-07, Iteration 16. PR #121 merged with both checks passing. P0 #65 now has the official venue vector, an exact fill check against its root and visible evidence labels for recent history. The testnet venue indexer, past-order projection and live reconciliation remain open. CEO decisions #99 and #103 remain open.

2026-12-07, Iteration 15. PR #120 merged with both checks passing. P1 #68 adds Advanced order review by default, a local shortcut and checks through signing. Simple still requires review. FC-12 awaits live qualification. CEO decisions #99 and #103 remain open with no stated deadline.

2026-12-07, Iteration 14. PR #119 merged with both checks passing. P1 #67 adds exact Advanced order sizing, fee estimates and market search with shared favourites. Review and merge remain open. FC-12 still needs live qualification. CEO decisions #99 and #103 have no stated deadline.

2026-12-07, Iteration 13. PR #118 merged. P0 #71 and #72 enforce hosted and static policies, serve local fonts and remove the Drive backup client. Local restore completes with the chain offline. Independent gateways and deployed wallets still need qualification under #74 and #57. #56 remains in progress. CEO decisions #99 and #103 have no stated deadline.

2026-12-06, Iteration 12. PR #117 merged. P0 #62 adds a practice market with its own funds for adding, buying, selling and sending. It supports refusals, partial trades, cancellation and lost replies without a real wallet. Adult usability sessions remain with #90. #56 continues separately. #57 still needs deployed links and real wallets. Decisions #99 and #103 remain with the CEO with no stated deadline.

2026-12-06, Iteration 11. PR #116 merged with both checks passing. Iteration 11 continues P0 #56 on local key backups. The restore form stays usable during a chain lookup, checks the local wallet before writing, and gives a next step for each known file or password error. #75 awaits review closeout. Release Sprint 06 still waits on real-wallet and deployed-link evidence for #57. CEO decisions #99 and #103 remain open with no stated deadline.

2026-12-06, Iteration 10. PR #115 merged. Iteration 10 takes P0 #75 and part of #56. CI now rejects a single detected inline sentence, down from 43 findings in 15 screens. Wallet key restore and removal confirmations require the local operation to finish. #56 remains in progress. #57 still needs deployed links and real wallets before release Sprint 06. CEO decisions #99 and #103 remain open.

2026-12-06, Iteration 9. PR #114 merged at 41a4b99. Iteration 9 continues P0 #56 on the bridge. The preview shows both routes and fees without a wallet. After a live send, the screen reports the source request and tells the trader where to check for arrival. Wallet declines, unknown outcomes and unread fee balances have distinct wording. #57 still needs real-wallet and deployed-link checks. Mainnet bridge qualification is tracked by #91. Decisions #99 and #103 remain with the CEO.

2026-12-06, Iteration 8. PR #113 merged. Iteration 8 takes independent P0 work from #56. Trade notices now distinguish the size requested from the exact amount traded and explain whether the rest is waiting or was cancelled. The transfer notice builders use the same status text as History. #57 remains open for deployed wallet links, real wallet runs and independent review. Release Sprint 06 waits on #57. CEO decisions #99 and #103 are pending.

2026-12-06, Iteration 7. PR #112 merged. P0 #57 continues in Iteration 7. The wallet chooser can retry an empty wallet on the same market and preserve the draft. A simulated SubWallet bridge covers refusal and retry. Actual desktop and phone checks, deployed app-opening links and independent review remain open. Release Sprint 06 waits on #57. Decisions #99 and #103 remain with the CEO.

2026-12-06, Iteration 6. PR #111 merged. Iteration 6 carries P0 #57 forward. A Simple buy or sell draft can move to a second browser through a market link and a local file. Chrome tests cover both buy and sell amounts beyond JavaScript's safe integer range. Deployed wallet links, real desktop and phone runs, and independent review remain open. Release Sprint 06 still waits on #57.

2026-12-06, Iteration 5. PR #110 merged and #102 is Done. Iteration 5 carries #57 forward. A browser test now exercises Nova discovery, permission refusal and retry through the shipped account provider with a simulated wallet. Deployed mobile links, cross-browser drafts, real wallet qualification and independent review are still open. Release Sprint 06 waits on #57.

2026-12-06, Iteration 4. PR #109 merged. Iteration 4 began early with #102. The Advanced form keeps its input corrections, hides internal diagnostics and describes uncertain and unfilled orders accurately. History explains that collecting coins yourself is optional and carries a fee.
All three review findings have test-first evidence and await independent review. Wallet qualification and draft handoff remain open under #57 in Iteration 3. Decisions #99 and #103 remain with the CEO.

2026-12-06, Iteration 3. PRs #107 and #108 merged. Iteration 2's layout items are Done. Iteration 3 began early with P0 #57 (release Sprint 05). Its first change checks whether a detected wallet is ready before offering or requesting a connection.
The sprint item remains in progress. Mobile links need deployment qualification and the draft handoff needs real wallet-browser runs. Independent review is pending. Decisions #99 and #103 remain with the CEO. No new deadline falls within the next 14 days.

2026-12-06, sprint TDD enforcement. The standing sprint rule requires a regression test before each behavior change, a passing run and a caught mutation. The proposed CI change verifies red checkpoints in Git and checks the PR evidence. Sprint closeout requires evidence for every delivered behavior. Independent review is pending. Main is unprotected. The merge-control decision remains tracked in #103. No deadline was set for that decision.

Newest first, dated, under 40 lines. Repo: Mitrio-Exchange/polkadex-orderbook-fe. Engineering record: docs/SPRINTS.md (status), docs/HANDOVER.md, docs/RELEASE-BACKLOG.md (frozen). Older entries: git history of this file.
