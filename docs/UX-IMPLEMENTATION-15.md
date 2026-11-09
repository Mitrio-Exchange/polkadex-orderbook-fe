# Frontend increment 15: carry the amount into Add funds

## Scope and outcome

Branch: `feat/ux-add-funds-draft`, based on `4405642`, the merge of PR #14 into
`venue/api-scope-reasons`. PR #14's CI passed before this increment started.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

Previously, Simple's Add funds button opened a generic page and dropped both
the coin and typed amount. A user with some trading funds but not enough saw
an insufficient-balance message without a direct funding action. The page
also lacked a direct first choice for coins already in the selected wallet.

Simple now carries the spending coin and exact missing amount through Add
funds into the existing wallet-to-trading form. The user can edit the amount
and must explicitly request the transfer and confirm in their wallet.

## Structured UX instructions

1. Offer **Add funds** when the selected spending coin has a known zero
   trading balance, or the entered amount exceeds its known trading balance.
   Keep the amount-field explanation. Do not infer a shortfall from an
   unread balance and do not change order-readiness rules.
2. For a buy, carry the quote coin that the user spends. For a sell, carry the
   base coin being sold. Do not copy a quote budget into a base quantity.
3. Calculate only the missing amount using exact decimal arithmetic. A user
   entering `30 USDT` with `12.3 USDT` ready to trade gets a `17.7 USDT`
   suggestion. A zero balance carries the full valid amount. Empty or invalid
   input carries the coin without inventing an amount.
4. Normalize Simple input as that form already does, then preserve the amount
   as decimal text. Do not round through a JavaScript number when navigating,
   editing or submitting the transfer.
5. Title the choice screen **Add funds**. Ask **Where are your coins now?**
   Put **In this wallet** first, with **Choose how much to move into trading.**
   This opens the existing transfer form with coin and amount selected.
6. Offer **On another network** through the existing bridge route. Say that
   the user chooses its supported network and coin on the next screen. Do
   not reuse a same-chain amount as a bridge amount: fees, conversion and
   supported assets have different rules. Bridge prefill remains future work.
7. For **In another wallet**, show the selected main wallet address and name
   the intended chain. Never show a device's trading key as a destination.
   Explain that coins must arrive in the wallet before moving into trading.
8. Carry the suggestion in browser navigation state, scoped to the main
   wallet, genesis hash, venue ID and pallet. Put only the asset ID in the
   ordinary URL. Do not include addresses, amounts, keys or signatures in a
   shared link or send them to a separate service.
9. Treat navigation state as untrusted input. Validate its version, context,
   asset identifier and bounded decimal format. Accept the backend's full
   `Local(u128)` asset-ID range. Malformed or mismatched state does not prefill
   an amount and explains that it must be entered again.
10. Resolve the requested coin against current loaded assets by its ID. If it
    is missing, leave the selector unchosen and submission disabled. Never
    put the suggested amount against the first unrelated coin. When the
    requested coin loads, preserve the suggested amount for it.
11. Say **This amount came from your trade. You can change it before confirming
    in your wallet.** Also say **Adding funds does not place a trade.** The
    suggestion is not a fresh balance check, a guaranteed requirement or
    permission to submit either transaction.
12. Clear the amount when the user chooses another coin or transfer direction.
    Retain the selected coin when changing direction. Remount the form for
    wallet or navigation-context changes; never carry another wallet's amount
    or pending callback into the replacement form.
13. Match the selected signing wallet to the main wallet whose balances are
    shown. Compare valid addresses by their bytes when their SS58 spelling
    differs. A malformed or different address blocks submission with a
    visible explanation instead of throwing during render.
14. Require valid coin decimals and an exact positive `u128` amount before a
    wallet-to-trading submission. If details are unknown, explain the missing
    data. If the amount is too precise or too large, ask the user to change
    it. Never silently truncate this form's entered amount on send.
15. Enforce the known transfer capacity as well as the raw balance. A native
    amount must leave the quoted fee and chain-required reserve when those
    values are known. Show the amount that fits. Keep the existing distinct
    unknown-fee handling; an unavailable estimate is not a zero fee.
16. Freeze coin, amount, direction and Max while awaiting the wallet or
    transfer result. Guard submission synchronously so two clicks before
    React renders cannot create two transfers. Keep the amount after a failed
    action so it can be corrected; clear it after the existing hook succeeds.
17. Do not place a trade after adding funds. The original trade draft still
    follows increment 13's page-lifetime rules. The user returns to trading,
    checks current funds and prices, and explicitly reviews a new trade.

## Backend compatibility and decentralization

| Source checked | Consequence |
|---|---|
| Settlement `lib.rs::deposit`, `do_deposit` | The main wallet signs an on-chain transfer. Registration, halt state, enabled asset, positive amount, pool cap and pending-deposit limits remain authoritative. |
| `venue-core/src/types.rs`, frontend `codec.ts` | Native or local `u128` asset IDs; metadata defines decimal conversion. Tickers are display labels, not stable identity. |
| Frontend `chain.ts::deposit` | The existing call uses the configured pallet, encoded asset and integer amount. No endpoint or runtime change is introduced. |
| `useDeposit`, `units.ts` | Decimal text reaches smallest-unit conversion intact. An integration regression checks a value beyond JavaScript's exact integer range. |
| `useFunds`, `capacity.ts`, `feeQuote.ts` | Existing balance observations, reserve and fee estimates remain the source of transfer eligibility. Unknown is not replaced with zero. |

The suggestion lives in this browser's navigation history. It introduces no
custodial service, central profile, remote draft store, sponsor dependency or
new signature type. The wallet still authorizes the actual chain call. Opening
Add funds or following a choice does not submit it.

Both hosted routes and IPFS hash routes use the same flow. A rendered hash
router test follows Simple to Add funds to Transfer and checks that the URL
contains neither the amount nor wallet address. There is no server redirect
or rewrite requirement.

Navigation state is not an exported backup or cross-origin protocol. Copying
the URL or opening a new origin can lose the amount. Browsers may restore
their own history state; it remains an editable old suggestion, never an
authorization or an automatically refreshed shortfall. Keys and unresolved
order recovery stay under their existing rules.

## Self-review findings and fixes

- Copying the full typed amount would overfund a partly funded trade. Exact
  subtraction now carries the missing amount, with buy/sell and decimal
  separator tests through the real screens.
- Transfer previously resolved a missing requested asset with `rows[0]`.
  The new delayed-catalogue test showed why that could apply a quote-coin
  amount to a native token. Explicit unresolved selection now stays unchosen.
- Transfer previously passed its numeric comparison value to the deposit
  hook. It now passes canonical decimal text. The real hook conversion is
  checked with `9007199254740993.000001` for a six-decimal asset.
- The form calculated a fee-aware maximum but did not enforce it against a
  typed amount. A rendered test now blocks spending the fee/reserve and
  confirms the Max amount remains usable.
- The first draft parser assumed a small local-asset integer. Backend codec
  inspection showed `u128`; a failing boundary test drove the correction.
- Comparing mismatched addresses directly could throw for malformed input.
  The comparison now fails closed with a visible wallet explanation.
- Mutation loading alone leaves a gap before the next render. A synchronous
  guard and local sending state prevent duplicate clicks and freeze inputs.
- A selected-wallet object can exist before it has an address. A failing
  rendered regression showed the old truthiness check enabled submission;
  the form now requires a nonempty address before opening the wallet.
- The maintained external UX-learnings copies and OFE checkout were absent.
  The entire tracked learnings file was compared across the merge with no
  changes; relevant language, input, unknown-state and capacity rules were read.

## Validation and remaining work

Implementation began with failing helper and rendered-flow tests. Regression
coverage includes wallet/network mismatch, unknown balances, unsupported or
late assets, exact amounts, editing, direction changes, fee/reserve capacity,
precision, duplicate submission, wallet refusal and IPFS hash navigation.
Final release checks passed:

- Full preflight: all guards, TypeScript, 157 Vitest files / 2,289 tests,
  six Node IPFS package tests and the 17-file hosted production artifact check.
- Static IPFS build and independent package verification: 20 files. This
  fixture-configured artifact is stamped with the base commit and uncommitted
  changes; it is not a configured clean release to publish.

This increment does not implement first-use registration, sponsor changes,
bridge amount conversion, cross-origin draft migration, a deposit recovery
journal, automatic trade continuation or a new funding tracker. Existing
funding status, setup and uncertainty handling still need their separate
roadmap work. In particular, the existing transfer success sentence says
funds can be traded immediately. That earlier status behavior is not changed
here and needs to follow an observed gateway update in the funding-tracker
increment. Chain confirmation alone does not establish that update.

The legacy balance/capacity model and fee estimate still use numeric values
for comparisons, and its Max calculation keeps eight decimal places. This
increment preserves submitted decimal precision but does not claim to make
that whole balance and fee model exact. A later funding increment should use
integer wallet balances and price the exact requested extrinsic throughout.

Before release, exercise the deployed wallet, registration and balance flow
on hosted and isolated IPFS origins. Check narrow-screen layout, wallet
rejection, live fee/reserve changes and loading failures. No funded trade,
chain transfer, deployment or IPFS publication was performed here.
