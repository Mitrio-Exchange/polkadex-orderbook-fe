# UX implementation 22: see what stays in the wallet

Status: implemented locally for review, based on merged PR #21,
`10880838f13eace30da6541215b6d5637392af35` on `venue/api-scope-reasons`.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

Follow-up: `UX-IMPLEMENTATION-23.md` addresses the local-asset Max limitation
identified in section 7. For that runtime, local Max now keeps the asset
minimum; the zero-after-Max case below records this increment's old behavior.

## 1. Goal and user instructions

Before moving coins into trading, answer the question "What will I have left?"
Show the transfer coin and the coin that pays the network fee separately.
Keep arithmetic exact while labeling the result as an estimate: fees and
balances can change before the wallet sends the transfer.

User instructions:

1. Open **Add funds**, choose **In this wallet**, and pick a coin.
2. Enter an amount or choose **Max**.
3. Read **Left after this move** below the network fee.
4. For a native-coin transfer, show one remaining amount after the move and fee.
5. For another coin, show that coin's remainder and the fee coin's remainder.
6. Show **Not known** when the app cannot calculate a figure. Never use zero
   in place of a failed balance or fee read.
7. Check the amount in the wallet before confirming. The preview does not send.

## 2. Screen and accessibility instructions

1. Show the preview only for wallet-to-trading transfers with a positive,
   representable amount, a matching selected wallet and no known limit breach.
   Leave it absent for empty/invalid input and trading-to-wallet requests.
2. Place it after the existing fee and retry controls, before the submit
   button. Keep it a compact section rather than another confirmation step.
3. Use the section title **Left after this move**. Label each row with its coin
   and say **About X COIN** for a calculated amount.
4. For a non-native coin, preserve its known remainder when the fee is unknown;
   only the fee-coin row becomes **Not known**. For a native transfer, an
   unknown fee makes the single remainder unknown.
5. Say **Based on your shown wallet balances. The network fee may change.**
   The existing native balance reader uses free funds less frozen funds.
   Explain **Locked COIN is left out of this estimate.** Use the configured
   native symbol; do not present this as the wallet's complete wealth.
6. Distinguish reading balances from a failed wallet read. A failed trading
   balance read must not invalidate a successful wallet balance read.
7. Use a named section and a description list. Announce updates politely and
   keep exact long amounts able to wrap on narrow screens. Keep keyboard
   controls and the existing fee retry action reachable.
8. Clear the preview when the coin, direction or main wallet changes. Hide it
   when the selected signing wallet no longer matches the viewed wallet.
9. Hide the projection as soon as submission starts. A new balance received
   during submission may already include the transfer; subtracting it again
   would show a false remainder. Continue with the existing progress/recovery UI.
10. Keep all new words in `src/copy/walletRemainder.ts` and run the sentence,
    syllable, jargon and unsupported-promise checks.

## 3. Calculation and data instructions

| Transfer | Selected coin left | Native fee coin left |
|---|---|---|
| Native coin | Shown native balance minus entered amount minus estimated fee | Same value; display one row |
| Another coin | Shown coin balance minus entered amount | Shown native balance minus estimated fee |

1. Use integer smallest units throughout. Accept only exact decimal text,
   decimal metadata from 0 through 38, and observations within u128 range.
   Never reconstruct an exact value from a JavaScript floating-point number.
2. Read the fee from the quote for the entered encoded call, sender and runtime.
   Do not borrow the separate full-balance quote used by **Max** while the
   entered amount is still being priced.
3. Do not subtract the keep-alive reserve again. It remains in the wallet.
   For example, with 10 native coins, a fee of 0.0128 and reserve of 0.001,
   Max is 9.9862 and the remainder is 0.001, not zero.
4. Subtract a fee from its own coin only. Asset identity, not matching ticker
   text, decides whether the transfer and fee use the same coin.
5. A zero read is valid. An unread, malformed, over-precision or out-of-range
   value is unknown. A negative result is unknown rather than clamped to zero.
6. Expose `walletBalanceState` from `useFunds`: `loading`, `failed` or `ready`.
   A failed read takes priority even if React Query retains old data. Use only
   ready wallet values in this projection. Existing balance tables and transfer
   submission rules retain their established behavior.
7. Format through the existing exact `amountText` helper, with up to 38 places
   and downward rounding. Preserve the last unit and use grouped decimal text.
8. Add no new balance polling, endpoint, wallet signature or storage record.
   This view reuses the reads and quotes already used by the transfer form.

## 4. Acceptance criteria

| Situation | Required behavior |
|---|---|
| Native transfer with a known fee | One row; amount and fee subtracted once |
| Native Max | Reserve remains in the displayed remainder |
| Local coin transfer | Two rows; native fee never reduces the local coin amount |
| Local Max | A calculated zero is shown as an estimate, not a successful-transfer claim |
| Large balance or a single smallest unit | Exact decimal text survives calculation and formatting |
| Fee pending or failed | Native remainder unknown; no use of the Max quote |
| Wallet read failed with cached data | Unknown remainders and a failed-read explanation |
| Trading read failed, wallet read succeeded | Wallet projection remains usable |
| Blank, invalid, over-precision or known over-limit amount | No stale numeric preview |
| Coin/main wallet changes | Amount and preview reset |
| Signing wallet mismatch | Preview hidden; existing wallet warning remains |
| Submission starts and balances update | Projection hidden; no double subtraction |
| Trading-to-wallet request | No deposit-fee or wallet-arrival prediction |

## 5. Backend compatibility and decentralization

The settlement pallet's `deposit` accepts an asset and u128 amount and calls
`do_deposit` with `Preservation::Preserve`. The preview leaves the existing
registration, halted-state, asset, pool-cap and keep-alive checks in place.
It predicts a successful transfer from current observations; it neither proves
that the chain will accept it nor models the costs of a failed extrinsic.

The frontend's `chainReader.holdings` reads native `system.account.data.free`
less `frozen`, and local-asset account balances. The existing `paymentInfo`
quote supplies native fee units. No matching-engine or gateway API changes
are needed. No fiat quote, centralized balance cache or hosted estimate
service is introduced.

Independent validators can serve the same static build through IPFS and
configure their own chain endpoints. Calculation happens in the browser;
the user retains their signing wallet and keys. Reading through an operator's
RPC still depends on that node's answers. This display adds no light client,
consensus verification or guarantee of funds being available at execution.

## 6. Correct the withdrawal-recovery plan before implementing it

Following the prior sprint's plan uncovered an identity distinction that must
be preserved in the guide and a future tracker:

| Identifier | Backend meaning | Recovery instruction |
|---|---|---|
| `WithdrawRequest.nonce` | Signed anti-replay nonce; gaps are allowed | Save as part of the original request identity |
| `GET /orders.withdrawal_nonce` | Last accepted signed-request nonce | Do not interpret as the leaf ID or as proof of a particular request |
| `WithdrawalId.nonce` | Separate per-account counter, incremented once for each accepted withdrawal | Use only after establishing its mapping to the saved request |
| Snapshot and index | Position of a leaf in a proposed tree | Can change between proposals; not stable request identity |

`engine/venue-core/src/state.rs`, `apply_withdraw`, advances the signed nonce
with `request.nonce` and separately sets the leaf ID from
`withdrawal_counter(main) + 1`. For example, a first accepted request may sign
nonce 7 while receiving leaf counter 1. The numbers are not interchangeable.

`engine/venue-engine/src/gateway/mod.rs`, `render_effect`, returns only index,
asset and amount inside `withdrawal_recorded`; it omits the ID present in the
core effect. `withdrawals_message` also omits that mapping. The proof endpoint
does return the leaf's stable ID, but the proof alone cannot identify which
saved signed request produced it.

Instructions for the next durable-withdrawal increment:

1. Define a recoverable mapping from a signed request identity to the assigned
   withdrawal ID. Include it in replies and a read path that survives a lost
   reply, or derive and verify it from the public log. Every suitable operator
   should be able to serve the same rebuildable data.
2. Persist public request data before sending. Do not save signing keys or
   replayable signed payloads merely to recover status.
3. Preserve uncertain outcomes until the exact request can be reconciled.
   Matching amount, larger nonces or a coincidentally equal counter is not proof.
4. After establishing the mapping, verify a candidate leaf against the correct
   chain commitment and read its claim state. Label unverified node reports.
5. Test nonce gaps, refusals, two equal-amount requests and competing clients.
   A stream-only addition of `withdrawal_id` does not solve lost-reply mapping.

`UX-IMPLEMENTATION-21.md` and roadmap ask V8 are corrected accordingly. The
backend proposal has not been sent or implemented; pre-existing backend edits
remain untouched. Durable withdrawal recovery is still separate work.

## 7. Self-review and validation

1. The fastest arithmetic assumption was to reuse the Max capacity. That
   capacity excludes retained reserve and would understate what stays. Use
   observed balance minus costs, with a test for the retained reserve.
2. The initial preview continued during submission. A failing rendered test
   demonstrated the risk of subtracting the amount again after a balance update.
   Hide the projection while busy and keep the existing progress path.
3. Cached wallet data can coexist with a failed refresh. Add wallet-specific
   read state and test that stale values do not support the new projection.
4. A native balance is not the wallet's total wealth. Review the actual chain
   reader and disclose its locked-funds limit beside the preview.
5. The withdrawal proof contains an ID, but not the signed request nonce.
   Correct the prior guidance rather than implementing an unsupported match.
6. The existing local-asset Max uses the full shown balance, while backend
   `transfer_keeping` passes `Preservation::Preserve` to both native and local
   asset transfers. Asset minimum balances or freezes may reject that move.
   This increment does not change transfer eligibility; a zero projection is
   arithmetic, not assurance that the chain permits emptying an asset account.
   Asset-specific keep-alive/freeze-aware capacity needs a separate fix.

Tests were observed failing for the missing calculation, preview and wallet
read state. A copy-check failure was corrected with simpler wording. Rendered
tests use the real fee hook and encoded deposit calls with the installed
Polkadot `paymentInfo` response shape; pricing never signs or sends a transfer.

Final validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 176 files, 2,660 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture artifact records the merged base plus uncommitted changes;
it was not published. Existing advisories remain: the missing
`@polkadot/ui-settings` peer, absent OFE checkout, dependency annotation/eval
warnings and large chunks. No live wallet or funded-transfer test was performed.

The maintained UX learnings copies were unavailable at the documented paths.
The whole tracked copy was compared with the prior sprint commit with no
changes; event evidence, uncertain-state and wallet-cost rules were reread.
The upstream check reported the absent OFE checkout.

## 8. Release qualification and remaining work

1. Check the preview at phone widths and in desktop/mobile wallet browsers.
   Confirm keyboard and screen-reader access without announcements obscuring
   the wallet action. Test long coin labels and 38-place amounts.
2. On testnet, compare estimates with finalized balance changes for native and
   local assets, including locked native funds and fee changes. Use the same
   tests on isolated IPFS origins and independently operated RPC nodes.
3. Test beginner comprehension: identify the two coins, explain **Not known**,
   and understand that the reserve stays and the fee can change. Automated
   readability checks alone do not establish exchange usability parity.
4. Continue durable withdrawal identity/recovery work, verified trading-credit
   evidence, never-included transaction evidence, asset-specific keep-alive
   limits, first-use setup and bridge amount handoff. Full browser replay
   qualification from sprint 21 remains.
