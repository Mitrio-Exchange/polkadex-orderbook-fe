# Polkadex Orderbook: roadmap

The order of work, what is done, what we need from the venue team, and what is
still open. Updated as work lands. Phases refer to the parity matrix in
`PRODUCT.md` section 5.

From 2026-11-28 the order of work is the GitHub Project,
https://github.com/orgs/Mitrio-Exchange/projects/1. Before that it was
[archive/SPRINTS.md](archive/SPRINTS.md), built from the 18 Nov 2026 review (kept privately) and the stories in
[RELEASE-BACKLOG.md](RELEASE-BACKLOG.md). The phases below stay as the product
scope; the project's iterations are how they are delivered.

[FEATURE-COMPLETION.md](FEATURE-COMPLETION.md) fixes the acceptance checklist
for this scope. Use its stable IDs in future work and record evidence when
closing a criterion. Implementation and launch qualification are separate.

---

## Phase A: foundations and the Simple buy (now, no venue dependency)

| Item | Status |
|---|---|
| New repo from the venue team's build, their newest API layer (`venue/api-v0.6.14`), old backend removed | done 2026-10-28 |
| Withdrawals on their own nonce counter (ruling 73) in the venue service | done 2026-10-28 |
| Polkadex Orderbook brand, original Polkadex colours and logo | done 2026-10-28 |
| Chain back to Polkadex and PDEX | done 2026-10-29 |
| This docs set, reviewed; Mitrio docs archived | done 2026-10-29 |
| Copy deck (`src/copy`): terms, strings, word and syllable caps, jargon and promise checks | done 2026-10-29 |
| Pure trading maths (`src/lib/trade`): spend to quantity from the book, price guard, smallest order, fees | done 2026-10-29 |
| Venue service: limit orders with time in force and post only; what an order did, from its reply | done 2026-10-29 |
| Simple buy and sell v3 (UX 2.1, 2.2): spend first, chips, live estimate, review sheet, result screen, plain reasons for failures | done 2026-10-29, reviewed |
| Public new-order readiness in Simple and Advanced, review gating, fresh service checks before signing and preserved drafts | implemented in increment 12; deployment qualification remains |
| Separate Simple and Advanced drafts retained while switching views; preferred view remembered locally; drafts cleared on market or existing wallet/key changes | implemented in increment 13; browser qualification remains |
| Trading funds on known Simple results, checked against wallet and order sequence; independent read failures and manual refresh | implemented in increment 14; browser and deployment qualification remains |
| Matching-engine whitepaper grounded in the reviewed backend, with decentralization assumptions and defined IPFS roles | documented in increment 14; live operator configuration and backend qualification not established |
| Simple Add funds carries the spending coin and exact shortfall into wallet-to-trading, with editable wallet/network-scoped suggestions | implemented in increment 15; live wallet/IPFS qualification and bridge prefill remain |
| Set my price: explicit review and conversion from Simple spending to an Advanced limit draft, exact amount submission and backend step checks | implemented in increment 24; live wallet and mobile/browser qualification remain |
| Chosen-price placement in Simple: separate review, GTC submission, current-context checks and waiting-aware results | implemented in increment 25; live wallet, independent-node and mobile/browser qualification remain |
| Device trade blocks in Simple: distinct local-key and named-node reasons, explicit recovery routes and context-bound unlock actions | implemented in increment 26; real wallet, independent-node and mobile/browser qualification remain |
| Recent-price chart in Simple: direct public node reads, bounded coverage labels, stale/failure states and text details | implemented in increment 27; independent-node, IPFS/browser and beginner qualification remain |
| Waiting trades in Simple: optional polling, exact remaining/held amounts, bounded consistent reads, failure states and existing management routes | implemented in increment 28; wallet, independent-node and browser qualification remain |
| Device setup recovery: named finalized refusals, saved direct transaction identity, bounded receipt checks and a fresh explicit review | implemented in increment 29; legacy/sponsor receipts and live wallet/IPFS qualification remain |
| Real buy entry at `/swap`: listed markets, exact Simple buy links and separate funding, replacing simulated quotes and success | implemented in increment 30; live browser/IPFS qualification and actual routed Convert remain |
| Stop a waiting trade within Simple: explicit review, exact cancellation evidence, bounded/context-checked sends and preserved drafts | implemented in increment 31; live wallet/IPFS qualification and durable cancellation recovery remain |
| Saved stop requests: persistence before dispatch, same-origin duplicate prevention, retained receipts and bounded read-only observations after reload | implemented in increment 32; exact lost-receipt recovery, portable files and live wallet/IPFS qualification remain |
| Simple v3 follow-ups: exact cancellation recovery and complete outcome tracking; longer chart periods and daily metrics with verified history coverage | next |
| Exact transfer balance/capacity comparisons and Max; quote the entered transfer, with timeout/retry and sender/call/runtime-scoped fees | implemented in increment 16; live wallet, runtime and narrow-screen qualification remain |
| Transfer progress while the page is open: exact finalized deposit receipts, bounded public node reports, truthful withdrawal requests and uncertain-send handling | implemented in increment 17; live wallet/IPFS qualification remains |
| Deposits saved before broadcast, same-origin tab coordination and bounded finalized-history recovery after reload, with Stop/Continue and explicit acknowledgement | implemented in increment 18; real wallet/browser/archive-RPC qualification remains |
| Public deposit recovery files, explicit preview/import, same-wallet and network checks, fresh history search across browser/IPFS origins | implemented in increment 19; real browser downloads and independent-node qualification remain |
| Explicit archive-node choice for saved deposits, isolated read connections, identity/receipt checks, Stop and bounded cleanup | implemented in increment 20; live archive-node and browser qualification remain |
| Keep node links out of optional error reports and replay diagnostics; shared plain-language privacy notices | implemented in increment 21; full browser replay and operator qualification remain |
| Exact wallet remainder preview before moving into trading, separate fee-coin cost and wallet-read failure state | implemented in increment 22; live wallet and narrow-screen qualification remain |
| Local-coin Max preserves the asset minimum and respects asset/account status; failed reads block the move; recheck before signing | implemented in increment 23 for the reviewed runtime; live wallet, independent-node and narrow-screen qualification remain |
| Funding follow-ups: durable withdrawal requests and claim tracker with verified request-to-ID mapping; evidence for never-included transactions; independently verified trading-credit evidence; setup and bridge amount handoff; requalify limits when runtime balance hooks change | next |
| Indexer client and browser cache (`src/lib/indexer`): transfers first (their events exist now), then trades and past orders from each snapshot's `outcomes.scale` (name and root fixed by venue PR #33; the format is `formats.md` section 10) | next |
| Demo mode: a mock venue that behaves and fails like the real one, needed before the usability test in `UX.md` section 8 | next |
| Venue CI fix: Node 22 for `@hyperbridge/sdk` 2.5.0; tests read `.env.example` for the `VENUE_*` settings | merged into main in PR #1 on 2026-11-06 |
| Named refusal codes through `failureOf` and Simple's `plainReason`, with compatibility for older gateway responses | implemented on this branch; runtime qualification remains |
| When the venue PR with the fills file lands: the indexer contract's file name, format and root field (`INDEXER.md`) | done in sprint 10: `outcomes.scale`, `formats.md` section 10, `outcomes_root`; `VenueTrade` and `VenueOrder` fields unconfirmed until section 10 is read |
| Venue PR #33 (`venue/api-d36488f`: rulings 79, 82, 83, 84 and the 17 November testnet genesis) | merged into main on 2026-11-19 |
| Adopt venue PR #33 (sprint 10, story R1): disputed holds in plain words, the exit state in the venue service, docs | implemented on `sprint-10-adopt-venue-pr33` 2026-11-19, awaiting review |

## Phase B: everyday use

Mobile wallet connection (WalletConnect and the wallet apps' own browsers),
because a phone is where Binance is easy; the "Get a wallet" sheet; Home and
Markets at parity (search, favourites, gainers and losers, sparklines); Funds
with one balance per asset and USD estimates; Add funds, Add from another
network, and Send to wallet with trackers and automatic claims; first-visit
setup with sponsored registration and device limits; History on the indexer with
CSV export; This device; Help written in the same plain words; complete
qualification of increment 25's chosen-price trading within Simple and its
existing trade-management route.

## Phase C: Advanced and more

Advanced terminal at parity (UX 2.3): book grouping and click-to-fill, slider,
time in force, post only and expiry, side-by-side forms, keyboard, review
switch, cancel all, CSV; price alerts; Convert (any coin to any coin through
USDT); the exit screen and a drill on a halted testnet.

## Phase D: launch

Accessibility audit, the usability tests in `UX.md` section 8 on the final
build, performance budgets, closed beta.

---

## Asks to the venue team

| # | Ask | Why | Status |
|---|---|---|---|
| V1 | Each snapshot publishes its fills and order outcomes next to `ledger.scale`, with a root in the summary the validators sign (decision D1, `ARCHITECTURE.md` 3.2) | O1: trade history with no central database | done: ruling 79, landed in PR #33 (merged 2026-11-19): `snapshots/<id>/outcomes.scale` and `outcomes_root` in the 198-byte summary. The test vector is Q8 |
| V2 | Send API PRs to `Mitrio-Exchange/polkadex-orderbook-fe` | The new repo replaces `mitrio-exchange-fe` | sent 2026-10-29 |
| V3 | Sponsored setup: how farming is stopped, and the device key's limits | The pallet refuses a deposit from an unregistered account | answered 2026-10-29: a governance-set minimum wallet balance, a per-IP limit, a daily cap and a small float; reviewed setup now passes the signed scope; deployed sponsor qualification remains |
| V4 | Stop-limit orders (and later OCO) | Advanced parity with Binance | later |
| V5 | A quote-sized market buy ("spend X") | Lets Simple drop its IOC workaround (old ask A6) | later |
| V6 | Average fill price and fee per order on `GET /v1/orders`, and history beyond 500 | History detail until the indexer has everything (old ask A8) | later |
| V7 | In `src/venue/errors.ts`, keep the core's reject reason name on the error (for example `reason: "InsufficientFunds"`) beside the sentence | The app words failures itself using stable reason names | agreed 2026-10-29 and implemented on this branch: `rejection()` keeps `reason`, and named gateway 4xx replies preserve it |
| V10 | Confirm the plain words for the exit's refusals and the disputed hold (sprint 10 drafts), and say what a revoked send means for the user: paid from the recovery snapshot, credited back, or decided case by case, and how the app can tell | Plain words for History and the exit screen must not promise an outcome nobody has confirmed; today a revoked send says only that a safety check stopped it for now | asked 2026-11-19 (review of sprint 10) |
| V8 | Expose a recoverable mapping from signed withdrawal request identity to assigned `withdrawal_id`, in replies and a read path | The signed request nonce and leaf counter differ. Stream IDs alone cannot reconcile a lost reply; verified public-log derivation is an alternative. See increment 22 | proposed; listed for the venue team in `HANDOVER.md` section 8 (section 7 before 2026-11-20) on 2026-11-18 |

Already answered on 27 October (A1, A2, A3, A4, A10, A11, A16, A17, A18, A19):
see `UX.md` and `src/venue/README.md`.

## Open questions

| # | Question | Owner |
|---|---|---|
| Q1 | Sponsored setup and farming | answered 2026-10-29 (V3) |
| Q2 | Which runtime and block the venue pallet arrives at on mainnet | not fixed: earliest the release after 393, staged on the testnet first; Vivek posts the block when it enacts. Start at the first block whose metadata has the pallet |
| Q3 | The testnet indexer host and URL, on the chain as reset on 17 Nov 2026 | Ajeesh |
| Q4 | The datafeed host and URL (`orderbook-addons/crypto-data-gateway-be`) | Ajeesh |
| Q5 | `min_notional` | answered 2026-10-29: quote smallest units against price per lot x lots, the order's quote value. That is what `simpleQuote.ts` compares (quantity x guard price, in the quote coin) |
| Q6 | Wallet addresses for the testnet tokens | Ajeesh, to Vivek |
| Q7 | The longest market list a device scope (`ProxyScope.markets`) accepts, so one setup covers every USDT market (decision D7) | Venue team |
| Q8 | A test vector for each snapshot's fills and outcomes file and its `outcomes_root` | partly answered by PR #33 (2026-11-19): name `outcomes.scale`, format `SCALE(Vec<OutcomeRecord>)` in `formats.md` section 10, root `outcomes_root` in the 198-byte summary. Still open: copy the venue repository's `docs/outcomes-vectors.json` into `src/venue/fixtures`, and `formats.md` section 10 itself. Venue team |
| K1 | Device key protection | answered 2026-12-24 (#99): D7's limits, plus an optional passkey or password lock (#403) |
| W1 | Which wallets the "Get a wallet" sheet recommends | answered 2026-12-24 (#99): Talisman, SubWallet and polkadot.js on a computer, Nova Wallet and SubWallet on a phone |
