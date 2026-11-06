# Frontend increment 16: exact transfer limits and fee checks

## Scope and outcome

Branch: `feat/ux-exact-transfer-limits`, based on `f03942d`, the merge of PR #15
into `venue/api-scope-reasons`. PR #15's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Previously, a chain balance became a JavaScript number before reaching the
transfer form. Max then cut it to eight decimal places. Even a one-unit
overspend could pass a numeric comparison on a large balance. The fee hook
also keyed its cache by function source text, which does not change with the
amount captured by that function.

Transfer now compares exact decimal text using integers, preserves every unit
in Max, and prices the entered deposit call for its actual signing address.
For example, `10.000000000001` native coins, a `0.0128` fee and `0.001` reserve
produce `9.986200000001`, without binary rounding or an eight-place cutoff.

## Structured UX instructions

1. Keep balances as exact text from chain integers through the funding hook.
   Use the venue's exact `freeText` for trading funds. Do not reconstruct either
   value from a display number. An unread or malformed value stays unknown.
2. Compare the entered amount, available balance, fee and reserve with integer
   arithmetic. Reject even one smallest unit above a known limit. Both transfer
   directions must fit the coin's decimals and the backend's positive u128 size.
3. Keep leading-dot and trailing-dot decimal entry. Explain oversized pasted
   input and amounts finer than one coin unit at the field. Do not truncate the
   amount when building its fee quote or submitting it.
4. Make Max copy the exact limit into the editable amount field. Native funding
   keeps the known fee and runtime reserve; a different asset uses its own
   balance, subject to the known native fee check. Preserve all supported coin
   decimals, including a single unit at 38 places.
5. Show actionable limits with their full precision. Ordinary ticker display
   rounding must not change a number the user is asked to enter. Allow long
   figures to wrap, and let the input shrink beside Max on a narrow screen.
6. Show **Network fee: about X COIN. Your wallet pays this cost.** Use the
   configured native symbol and the RPC's exact fee text. It is an estimate,
   not a promise of the final charge.
7. Build the unsigned deposit with the entered asset and exact smallest-unit
   amount. Ask the configured chain node for its payment information using
   the selected signing address. This must never open a wallet confirmation.
8. Keep a separate full-balance quote for Max. Filling Max then triggers the
   entered-amount check like any edit. If that check changes eligibility,
   update the limit before allowing submission. Full-balance pricing may
   conservatively reserve more than the final smaller call needs.
9. Scope cached fees to the encoded call, sender, configured genesis hash and
   RPC, native decimals and runtime specification version. Rebuild the call
   when the runtime version changes. A previous amount's late reply must not
   price the current amount.
10. While the current amount's fee check is running, say **Checking the network
    fee. Please wait.** Pause submission; leave editing available. Periodic
    checks run every 12 seconds while active, with normal query focus/reconnect
    refresh behavior. Never treat an in-progress or failed refresh as a current
    successful quote.
11. Bound each fee read to ten seconds. On failure, say **We could not check
    the fee. Leave some coins in your wallet for costs.** Offer **Check fee
    again**. That action repeats reads only, never a transfer.
12. Keep existing manual entry available after an unknown fee; the wallet and
    runtime can still reject it. Do not fill a native Max without both its fee
    and reserve. Distinguish unknown balance, missing reserve and missing fee
    in the explanation instead of blaming all three on the fee.
13. Name the actual known constraint: no coin, not enough native fee balance,
    or the native reserve. A fee large enough to exceed the available native
    funds blocks a different-coin transfer too. Show these limits before the
    user opens the wallet.
14. Charge no deposit fee or funding reserve against a trading-to-wallet
    request. That request uses a wallet message. A later claim is a separate
    chain transaction with its own fee and status requirements.
15. Preserve increment 15's wallet/deployment-scoped suggestions, wrong-wallet
    guard, explicit submit, duplicate-click guard and frozen submission fields.
    Reading a fee, pressing Max or adding funds never places a trade.

## Backend compatibility and decentralization

| Evidence checked | Implementation consequence |
|---|---|
| Settlement `lib.rs::deposit` and `do_deposit` | The main wallet signs an on-chain deposit of positive u128 units. Registration, halt state, enabled asset, pool cap and pending-deposit limits remain runtime decisions. |
| Settlement `Preservation::Preserve` | Do not assume the entire wallet balance can leave. Existing native reserve handling remains; this increment does not model every asset-account preservation rule. |
| Frontend chain holdings reader | Keep native free-minus-frozen and local-asset balance calculations as integers; expose decimal strings without Number conversion. |
| Venue `mapping.ts::toBalance` | Use exact `freeText` already derived from the gateway's integer balance. Numeric summaries remain separate. |
| Polkadot.js unsigned call and `paymentInfo(sender)` | Quote the actual encoded asset and amount. Read partialFee as a string instead of calling toNumber. No signature is requested for a quote. |
| Frontend native API provider | Its ready state can persist during reconnect. Also inspect the API's live connection flag when deciding whether a cached quote is usable. |
| Existing useDeposit and useWithdraw | No backend endpoint, signature format or submission mechanism changes. Precision is checked before calling either hook. |

All reads use the deployment's configured chain and venue endpoints. This
adds no custody service, signing service, central account or new endpoint.
Validators can serve the same static files from independent IPFS nodes.
Fee cache entries live in the existing browser query cache, not a remote
database. Fees need a live chain connection even when the UI is loaded from
IPFS; a static bundle cannot establish a current fee on its own.

The existing history-state suggestion and origin boundaries remain unchanged.
Quotes are observations, never signed permissions, receipts or proof of
available trading credit. They do not establish that an endpoint is honest.

## Self-review findings

- Chain conversion, rather than only the form, was the first place precision
  disappeared. The regression uses the chain codec's toBigInt shape and a
  balance beyond JavaScript's exact integer range.
- A function's source text was not a transaction identity. Tests now change
  amount and sender, and settle an old request after a newer quote.
- Runtime changes can keep the same API object. A failing test required call
  reconstruction on a changed specification version, not just a new key.
- A disconnected provider can still report its previous ready state. A
  regression checks the live API flag with that provider state unchanged.
- Blocking while quoting created a dead end if the RPC never replied. A
  failing timer test drove the ten-second deadline; a rendered test drove the
  retry action. Cancelling the observer removes timers and ignores late replies.
- An oversized pasted decimal disabled the button without explaining why.
  A failing rendered test now gets the precision/size message.
- A full-precision Max paired with a rounded limit sentence was inconsistent.
  A failing display and rendered test now preserve actionable digits. Existing
  ordinary price display settings are unchanged.
- An initial fee test's expected scale was wrong by three decimal places.
  It was corrected against integer division by the configured 10^12 units.
- The fee-hook fixture now keeps the same API object and query cache across
  rerenders. Its ten cases passed again with that production-like lifetime.
- The maintained external UX-learnings copies and OFE checkout were absent.
  The entire tracked learnings file was compared across the PR #15 merge with
  no changes. Relevant language, amount, fee/reserve and wallet-boundary rules
  were read from that tracked copy.

## Validation and remaining work

Work began with failing chain, fee-hook, integer-capacity and rendered transfer
tests. Self-review fixes also began with failing regressions. The rendered fee
tests use the real fee hook and deposit builder with chain-shaped RPC replies;
no wallet or network transaction is sent.

Validation passed:

- Full preflight: repository guards, TypeScript, 160 Vitest files / 2,340 tests,
  six Node IPFS package tests and the hosted production artifact check (17 files).
- Static IPFS build and independent package verification: 20 files. This
  fixture-configured artifact records the base commit plus uncommitted changes;
  it is not a configured clean release for publication.
- The ten fee-hook tests passed again after tightening their stable API/cache
  fixture. Production code was unchanged after the full preflight.

The fee is an estimate at a read, not a reservation. Actual execution can
charge differently or reject a changed balance, registration, pool cap or
other runtime rule. Native holdings still use free minus frozen, with the
reserve subtracted again for capacity; that existing rule can be conservative
when frozen funds already cover the reserve. Local-asset minimum balances,
frozen status and other preservation rules remain runtime-authoritative.

Unknown balance or fee handling intentionally retains manual entry. This is
not proof of affordability, and the wallet or chain can refuse it. Legacy
portfolio summaries, bridge capacity and the connect menu still have numeric
display paths; the new exact rules apply to this transfer flow.

The existing transfer success wording still needs the separate funding
status/recovery increment: chain confirmation alone does not prove the gateway
has credited trading funds, and a withdrawal request is not a completed claim.
First-use setup, wallet-remainder display, bridge prefill and cross-origin
recovery also remain separate work.

Before release, qualify real wallets, current fees, runtime changes, read
failures and narrow screens on hosted and isolated IPFS origins. No funded
trade, chain transfer, deployment or IPFS publication was performed here.
