# Polkadex Orderbook: roadmap

The order of work, what is done, what we need from the venue team, and what is
still open. Updated as work lands. Phases refer to the parity matrix in
`PRODUCT.md` section 5.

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
| Venue service: limit orders with time in force and maker only; what an order did, from its reply | done 2026-10-29 |
| Simple buy and sell v3 (UX 2.1, 2.2): spend first, chips, live estimate, review sheet, result screen, plain reasons for failures | done 2026-10-29, reviewed |
| Simple v3 follow-ups: "Set my price"; the new balance on the result; Add funds carrying the amount; the typed amount carried into Advanced and the view remembered; paused state on the button before review (needs a health read); the right sentence for each kind of device block; the chart with its coverage label | next |
| Indexer client and browser cache (`src/lib/indexer`): transfers first (their events exist now), then trades and past orders from each snapshot's signed trades file once the venue PR fixes its format | next |
| Demo mode: a mock venue that behaves and fails like the real one, needed before the usability test in `UX.md` section 8 | next |
| Merge the venue team's CI fix (Node 22 for `@hyperbridge/sdk` 2.5.0; tests read `.env.example` for the `VENUE_*` settings). Main is red without it. Checked here: the suite passes that way | waiting for their PR from `ci/node-22` |
| When the venue PR with V7 lands: word failures by the reason name, not the English sentence (`src/features/simpleTrade/messages.ts` `plainReason`) | waiting on the venue PR |
| When the venue PR with the fills file lands: the indexer contract's file name, format and root field (`INDEXER.md`) | waiting on the venue PR |

## Phase B: everyday use

Mobile wallet connection (WalletConnect and the wallet apps' own browsers),
because a phone is where Binance is easy; the "Get a wallet" sheet; Home and
Markets at parity (search, favourites, gainers and losers, sparklines); Funds
with one balance per asset and USD estimates; Add funds, Add from another
network, and Send to wallet with trackers and automatic claims; first-visit
setup with sponsored registration and device limits; History on the indexer with
CSV export; This device; Help written in the same plain words; "Set my price" in
Simple.

## Phase C: Advanced and more

Advanced terminal at parity (UX 2.3): book grouping and click-to-fill, slider,
time in force, maker only and expiry, side-by-side forms, keyboard, review
switch, cancel all, CSV; price alerts; Convert (any coin to any coin through
USDT); the exit screen and a drill on a halted testnet.

## Phase D: launch

Accessibility audit, the usability tests in `UX.md` section 8 on the final
build, performance budgets, closed beta.

---

## Asks to the venue team

| # | Ask | Why | Status |
|---|---|---|---|
| V1 | Each snapshot publishes its fills and order outcomes next to `ledger.scale`, with a root in the summary the validators sign (decision D1, `ARCHITECTURE.md` 3.2) | O1: trade history with no central database | agreed 2026-10-29 with the venue team's details; in their next PR |
| V2 | Send API PRs to `Mitrio-Exchange/polkadex-orderbook-fe` | The new repo replaces `mitrio-exchange-fe` | sent 2026-10-29 |
| V3 | Sponsored setup: how farming is stopped, and the device key's limits | The pallet refuses a deposit from an unregistered account | answered 2026-10-29: a governance-set minimum wallet balance, a per-IP limit, a daily cap and a small float; the call takes `scope` and the venue layer's `null` gets fixed |
| V4 | Stop-limit orders (and later OCO) | Advanced parity with Binance | later |
| V5 | A quote-sized market buy ("spend X") | Lets Simple drop its IOC workaround (old ask A6) | later |
| V6 | Average fill price and fee per order on `GET /v1/orders`, and history beyond 500 | History detail until the indexer has everything (old ask A8) | later |
| V7 | In `src/venue/errors.ts`, keep the core's reject reason name on the error (for example `reason: "InsufficientFunds"`) beside the sentence | The app words failures itself and today has to match the English sentence | agreed 2026-10-29: `rejection()` keeps it as `reason`, and the gateway sends the name on 4xx too |

Already answered on 27 October (A1, A2, A3, A4, A10, A11, A16, A17, A18, A19):
see `UX.md` and `src/venue/README.md`.

## Open questions

| # | Question | Owner |
|---|---|---|
| Q1 | Sponsored setup and farming | answered 2026-10-29 (V3) |
| Q2 | Which runtime and block the venue pallet arrives at on mainnet | not fixed: earliest the release after 393, staged on the testnet first; Vivek posts the block when it enacts. Start at the first block whose metadata has the pallet |
| Q3 | The testnet indexer host and URL | Ajeesh |
| Q4 | The datafeed host and URL (`orderbook-addons/crypto-data-gateway-be`) | Ajeesh |
| Q5 | `min_notional` | answered 2026-10-29: quote smallest units against price per lot x lots, the order's quote value. That is what `simpleQuote.ts` compares (quantity x guard price, in the quote coin) |
| Q6 | Wallet addresses for the testnet tokens | Ajeesh, to Vivek |
