# Orderbook front-end status (for the Group CTO)

2026-12-11, Iteration 77. Funds opens Send to wallet directly and keeps the selected coin across balance refreshes (#59). PR #182 merged at a9844c5. Saving and recovering a pending send and qualifying final payout remain open.

2026-12-11, Iteration 76. History exports indexed trades for a wallet and date range (#64). PR #181 (#63) merged at c78f832 after its hosted checks passed. Live venue indexer evidence, indexed orders and historical base receipts remain open.

2026-12-11, Iteration 75. PR #180 merged. History links indexed transfers to finalized network events (#63). The review corrected a deposit overlap check and added pre-submission review to the standing workflow. Indexed trade History (#64) is next. Live handler qualification remains open.

2026-12-11, Iteration 74. PR #179 merged. Reloading the Simple trade restores the signed transfer tracker and original budget (#58). Live credit evidence and independent review remain open. Network record links in transfer History (#63) are next.

2026-12-11, Iteration 73. PR #178 merged. Simple checks the spendable balance after funding and opens a current review for the original budget (#58). Restoring the tracker after reload is next. Correlated live credit evidence remains open.

2026-12-11, Iteration 72. PR #177 merged. Simple now opens Add funds in place and retains the budget while the wallet signs (#58). Reopening a fresh review after a current trading-balance read is next. Live trading-credit evidence remains outstanding.

2026-12-11, Iteration 71. PR #176 merged. Funds added can finish or resume a deposit date-range export (#64). In-place funding from Simple (#58) is next. Indexed trade/order coverage and live transfer qualification remain open.

2026-12-11, Iteration 70. PR #175 merged. Funds added reads older deposits and reconciles possible recent matches by finalized event sequence (#63). Deposit date-range export (#64) is next. Live venue-handler qualification remains open.

2026-12-11, Iteration 69. PR #174 merged. History can finish a collection date-range read for export and restart after an indexer rebuild (#64). Indexed deposits (#63) are next. Live venue-handler qualification remains open.

2026-12-10, Iteration 68. PR #173 merged. History reads older collected sends by funding wallet and merges exact recent overlaps (#63). Full range export (#64) is next. Indexed deposits and live venue-handler qualification remain open.

2026-12-10, Iteration 67. PR #172 merged. Checked collection dates now contribute to recent History ranges, ordering and CSV (#64). Indexed transfer lists (#63) are next. Live venue handlers and independent qualification remain open.

2026-12-10, Iteration 66. PR #171 merged. Recent collected sends support on-demand checks against matching indexed events (#63). Live handler qualification remains open. History v2 (#64) is queued for December 11.

2026-12-10, Iteration 65. PR #170 merged. Waiting shows and exports the exact limit price and size still on the book (#64). Full indexed History remains open. Chain Transfers (#63) is queued for December 11.

2026-12-10, Iteration 64. PR #169 merged. Indexed transfer caches rebuild when their rows and resume point disagree (#63). Live indexed reconciliation remains open. History v2 (#64) is queued for December 11.

2026-12-10, Iteration 63. PR #168 merged. Transfer history shows and exports the last successful read time for each list (#64). Full indexed coverage remains open. Chain Transfers (#63) is queued for December 11.

2026-12-10, Iteration 62. PR #167 merged. Sends to wallet reads assets outside the market catalogue and rejects incomplete withdrawal reads (#63). Live indexed reconciliation remains open. History v2 (#64) is queued for December 11.

2026-12-10, Iteration 61. PR #166 merged. History filters recent transfer rows and CSV by local date and explains omitted undated records (#64). Full indexed coverage and live reconciliation remain open. Chain transfers (#63) are queued for December 11.

2026-12-10, Iteration 60. PR #165 merged. Funds added reads all asset logs at one finalized block and shows the read block in History and CSV (#63). Indexed transfers and live reconciliation remain open. History v2 (#64) is queued for December 11.

2026-12-10, Iteration 59. PR #164 merged. History links connected wallets missing a trading key to This device and keeps deposits readable (#64). Indexed coverage and live reconciliation remain open. Chain transfers (#63) are queued for December 11.
