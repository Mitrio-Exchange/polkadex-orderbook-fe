# Decisions that bind the Orderbook front-end workstream

Decisions up to 2026-12-08, newest first. Newer ones are closed "[Decision] ..." items in the GitHub Project, https://github.com/orgs/Mitrio-Exchange/projects/1; add nothing here.

- 2026-12-08 (CEO, #81): use the spot sanctions eligibility rule for the mainnet interface. Use https://orderbook.polkadex.ee as the destination for former ocex users. Counsel review remains open.

- 2026-12-01 (CEO): every backlog item goes into the workstream's GitHub Project with a priority, when it is found. Orderbook = https://github.com/orgs/Mitrio-Exchange/projects/1.
- 2026-11-28 (CEO): the backlog and iterations are managed centrally in that Project and it is the source of truth; docs/RELEASE-BACKLOG.md and the docs/SPRINTS.md plan table are frozen (the docs were re-pointed in 5310cd6, merged).
- 2026-11-28 (CEO, posted on PR 48): the tablet header keeps one row ("Add funds" hidden below lg); on phones the logo loses its wordmark and the top bar is sticky only from md. The layout contributor does both in a follow-up PR. Issue #52 stays open until the venue ships X14.
- 2026-11-27 (CEO): RPC nodes two and three go on three regions of the hosting provider after the Polkapool traffic measurement and before the orderbook go-live.
- 2026-11-25 (CEO): the Advanced view's option is "Post only" (Binance's label), within its own word list.
- 2026-11-25 (CTO process): layout-only changes measured by an e2e spec may be TDD-exempt (docs/HANDOVER.md 7.1).
- 2026-11-23 (CEO): the Advanced view gets its own word list (ADVANCED_WORDS from docs/UX.md 6.1, scoped to the Advanced decks).
- 2026-10-07: rpc.polkadex.ee is the official RPC endpoint; so.polkadex.ee is legacy.
- Pending, on defaults until the CEO answers: L1 (bridge in the mainnet launch scope, default yes), K1, W1; the GitHub Team decision (#103; GitHub does not block merging a red PR until the organisation is on GitHub Team).
