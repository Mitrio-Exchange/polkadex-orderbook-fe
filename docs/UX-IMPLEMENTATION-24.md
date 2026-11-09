# UX implementation 24: choose a price without changing what the amount means

Follow-up: increment 25 adds reviewed placement within Simple. See
`UX-IMPLEMENTATION-25.md`; this document retains the original handoff scope.

Status: implemented locally for review, based on merged PR #23,
`7731ae49a474c3c9529a0368a80f241a1a8862e9` on `venue/api-scope-reasons`.
PR #23's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

Simple Buy asks how much to spend in the quote coin. Advanced Amount asks how
many base coins to trade. A bare copy between them changes the user's trade.
Add an explicit conversion that names both coins, respects the chosen price
and keeps each ordinary view switch independent.

User instructions:

1. Open a market in Simple. Choose Buy or Sell and enter an amount if ready.
2. Choose **Set my price**. The sheet starts with Simple's side and amount.
3. Edit the amount if needed, then enter your price per coin. A buy can trade
   at that price or less. A sell can trade at that price or more.
4. Read **Check your draft**. For a buy, check **Most you spend** and **Coins to
   buy, before fees**. For a sell, check **Coins to sell** and **Value at your
   price, before fees**. **Left from your amount** names any part not used.
5. Read the timing and fee explanation. Once placed, the trade can match at
   once. Any rest waits until it trades or you cancel. Fees come from what
   you receive, and the rate can vary.
6. Choose **Use draft in Advanced**. If an Advanced draft already has an amount
   or price, a visible notice says it will be replaced. This button only opens
   the reviewed draft; it does not ask for a wallet action or place an order.
7. Check Advanced's Amount and Price before its separate Buy or Sell action.
   Editing them can change what you spend. Use the existing order controls to
   check progress or request cancellation after a trade is placed.
8. Choose **Back to Simple** or press Escape to leave both old drafts intact.
   The original Simple draft remains intact after an accepted handoff too.

This sprint delivers a reviewed handoff into Advanced. Placing a chosen-price
trade entirely within the Simple screen remains separate work.

## 2. Screen, states and accessibility instructions

| Situation | Required behavior |
|---|---|
| Blank amount or price | Clear labeled fields; apply unavailable until valid |
| Nonzero, representable amount and valid price | Exact review with the paying and receiving coin names |
| Price between valid ticks | Explain the price-step problem; never silently change the chosen price |
| Quantity below one lot or the minimum order value | Name the minimum starting amount at this price |
| Fraction below an asset's smallest unit | Ask for a representable amount; do not truncate it silently |
| Valid amount with a part below one lot | Round down and show the unused amount in the paying coin |
| Missing or changed raw market terms | Invalidate the preview; Back remains usable |
| Existing Advanced draft | Explain replacement before explicit acceptance |
| Simple review, unlock, send or result is open | Do not open another handoff |
| Handoff open | Disable the underlying form and ordinary view switches |
| Existing wallet/key or market changes | Discard the handoff and both drafts through the existing context boundary |
| First wallet/key connects | Preserve the unsent work under the existing first-connect rule |
| Preference storage unavailable | Continue in memory; retain the existing preference warning |

1. Use the existing modal sheet: focus enters it, Tab stays inside, Escape and
   Back close it. Focus returns to Set my price on Back. After acceptance,
   focus the Advanced Amount field so the changed unit is immediately visible.
2. Keep the sheet body scrollable for small screens. Allow long coin names and
   38-place amounts to wrap. Keep both action buttons reachable within the body.
3. Announce the calculated review politely, label the amount and price inputs,
   and use alerts for actionable input problems. Remove old numeric previews
   when an input becomes invalid.
4. Keep missing data unknown. Do not invent a price from the last trade, use
   zero for missing market steps, or imply a current-book fill estimate.
5. Place all new words in `src/copy/priceDraft.ts`; run sentence, syllable,
   jargon and unsupported-promise checks. The price direction and possible
   immediate match must remain explicit: this is not a stop-order feature.

## 3. Calculation and integration instructions

Preserve the raw gateway integers in `Market.orderTerms`: `lot`, `tick` and
`minNotional`. The existing numeric display fields cannot reconstruct exact
large quantities or every per-lot price ratio.

Let `L` be base smallest units per lot, `P` the chosen price in quote smallest
units per lot, `B` the buy budget in quote units and `S` the sell amount in
base units. Derive `P` exactly from the entered price per whole base coin,
the two asset decimal scales and `L`.

| Draft | Whole lots | Base quantity | Pay | Value at the chosen price |
|---|---|---|---|---|
| Buy | `floor(B / P)` | `lots * L` | `lots * P` quote units | Same as Pay |
| Sell | `floor(S / L)` | `lots * L` | `lots * L` base units | `lots * P` quote units |

1. Require positive price/amount, positive lot/tick, whole-quote-unit per-lot
   price, exact tick divisibility and valid decimal metadata from 0 to 38.
   Bound text inputs and all wire quantities/notionals to u128. Use BigInt.
2. If the order is too small, compute
   `required lots = max(1, ceil(minNotional / P))` and show the required amount
   in the paying coin. Check multiplication bounds before offering that amount.
3. Never round the chosen price. Round quantity down to a whole lot and show
   the unused budget or unsold quantity. Do not subtract an assumed fee from
   the buy budget: the engine charges the buyer in base coins received.
4. Example: 30.01 quote coins, a chosen price of 0.8, and lots of 0.1 base
   coins produce 37.5 base coins, a 30-coin spending cap, and 0.01 unused quote.
   Selling 12.35 base at that price produces 12.3 base in the draft, 9.84 quote
   value before fees and 0.05 base left out. Neither example predicts a fill.
5. Normalize supported comma/space entry using the existing amount parser.
   Display the parsed amounts explicitly in the review. Do not change the
   source Simple draft when editing the sheet's local inputs.
6. Apply only after the explicit action. Replace Advanced side, quantity,
   price and type together; keep a Limit draft. The plain view switch still
   restores the prior independent draft without conversion.
7. Preserve exact text through Advanced `useCreateOrder` and the service.
   Remove the `parseFloat` handoff, widen the existing notification argument
   to accept exact text, and compute the displayed Advanced total without a
   floating-point round trip. Existing numeric callers remain supported.
8. Keep the normal readiness, device permission, signing and durable order
   recovery path on the later Advanced action. Draft review is not a promise
   of funds, market availability, acceptance or execution at a later time.

## 4. Backend compatibility and decentralized operation

| Reviewed source | Contract reflected here |
|---|---|
| `engine/venue-core/src/types.rs`, `MarketConfig` | Tick is quote units per lot; lot is base units; minimum is quote units |
| `engine/venue-core/src/matching.rs`, `validate` | Whole lots, price ticks, minimum notional, checked u128 products and payment-side reserves |
| `matching.rs`, `plan_fill` | Buyer fee comes from received base; seller fee comes from received quote; per-account rates can vary |
| `matching.rs`, `crosses`, `reserve_and_refund` | A priced order may match immediately; the unmatched GTC remainder can rest and retain funds |
| Frontend `mapping.ts`, `toMarket` | Preserve exact raw terms alongside legacy numeric display steps |
| Frontend `service.ts`, `orderFields` | Convert human price to per-lot units and default limits to GTC with post-only false |

Tests pass the actual `/markets` wire shape through `toMarket`, the draft
calculation and `orderFields`, and assert the encoded quantity, price, side,
GTC and post-only setting. No new backend API or matching behavior is required.

The new calculation and handoff run in browser memory. They use the loaded
market definition and a user-entered price, with no extra quote server,
private database, account registration service or remote draft storage.
Nothing new is placed in URLs or local storage; only the existing view-name
preference persists. Wallet keys and the later signing path remain under the
user's control. Independent validators can serve the static frontend through
IPFS using their own configured infrastructure.

Loaded market rules and the node's later responses retain their existing
trust and freshness limits. This change adds no light client or independent
proof of market state. The backend can still reject a changed rule, insufficient
funds or permissions. User edits in Advanced can change the reviewed cap.

## 5. Self-review and validation

1. The easiest wrong conversion was a fee-adjusted spending budget. Backend
   review shows that fees come from receipts. Size the bid from price times
   lots and label quantities before fees, without inventing a fee rate.
2. The UI's display steps are Numbers. Preserve raw integers instead of
   rebuilding backend terms from rounded floats. Include a lot larger than
   Number.MAX_SAFE_INTEGER and non-terminating per-coin tick ratios in tests.
3. Exact draft math alone was insufficient: Advanced used `parseFloat` before
   sending. A red rendered assertion caught that conversion. Preserve text
   through the hook, service call and notification, and display totals exactly.
4. A replacement must be deliberate. Tests verify Back preserves a previous
   Market draft, acceptance replaces it with the chosen Limit draft, and the
   original Simple side/amount survives either route.
5. A missing market during an open sheet originally removed the only way to
   close it while the underlying form stayed disabled. Keep the sheet and Back
   available with a details error; the boundary reset also closes the handoff.
6. Context and timing tests cover wallet/market changes, held Simple review,
   focus restoration, Escape, no signing before the separate trade action,
   changed terms, invalid fields, large quantities and locale input.
7. New copy failed the syllable check in two error sentences. Simpler wording
   resolved both without removing the named input constraint.

Red tests observed missing raw market terms, lost Advanced quantity precision
and the absent handoff. Validation passed with Node 22 and the example test
configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 181 files, 2,762 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture records the merged base plus uncommitted changes; it was not
published. Existing advisories remain: missing `@polkadot/ui-settings` peer,
absent OFE checkout, dependency annotation/eval warnings and large chunks.
No live wallet or funded-order test was performed.

The maintained UX learnings files were unavailable at the documented paths.
The full tracked copy matched the prior sprint commit; navigation consistency
and naming the actual constraint were reread. The upstream check reported the
absent OFE checkout. Existing backend documentation edits were left untouched.

## 6. Release qualification and next work

1. Check the sheet at phone widths and with a mobile keyboard, long coin names,
   keyboard-only operation and screen readers. Verify both buttons stay reachable.
2. On testnet, check a noncrossing GTC order, an immediate match and a partial
   match with a resting remainder. Verify fees in the received asset and
   cancellation through the existing controls. Do not mistake this for a stop.
3. Check permissions, insufficient funds, paused markets and changed rules
   between review and the later Advanced action. Existing recovery must still
   preserve uncertain sends without an automatic retry.
4. Repeat in isolated IPFS origins and independently configured nodes. Confirm
   that only the view preference persists, not amounts, prices or approvals.
5. Ask beginners to identify the paying coin, the converted amount, what may
   wait and when an order is actually placed. Automated readability checks do
   not establish centralized-exchange usability parity.
6. Continue full chosen-price execution within Simple, device-block wording,
   chart coverage, and the documented funding/recovery work. Withdrawal
   request-to-ID mapping remains a separate backend compatibility requirement.

No live order, funded test, backend edit, deployment or IPFS publication is
part of this local sprint.
