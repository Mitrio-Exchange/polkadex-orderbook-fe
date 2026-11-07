# UX increment 31: stop a waiting trade in Simple

## 1. Goal and user instructions

Advance FC-02 in [FEATURE-COMPLETION.md](FEATURE-COMPLETION.md). A beginner can
stop the remainder of a waiting trade without leaving Simple or losing the
amount they were entering. Full outcome history and durable cancel recovery
remain open; this increment does not mark FC-02 complete.

1. Open **Show waiting trades** in Simple. Reading the list sends no order or
   cancellation. Connect or unlock this device if the read needs it.
2. Choose **Stop trade** beside the intended row. The review names the buy/sell,
   trade number, remaining coins, price and held funds from that list.
3. Explain that coins already traded stay as they are. More may trade before
   the stop reaches the node. **Keep waiting** closes the review without signing.
4. Choose **Stop the rest** to authorize cancellation of that exact order.
   Unlock this device if asked. Dismissing unlock must discard the held action.
5. While sending, keep the review open and disable competing trade controls.
   Do not clear the Simple amount, switch views, or submit a new trade.
6. Show one of these outcomes, with **Back to waiting trades** as the next step.

| Outcome | Required evidence and meaning |
|---|---|
| This node says the rest stopped | The write reply is logged, has no rejection, and contains exactly one `closed` effect for this order with reason `Cancelled`. Its sequence is later than the original order ID. This is a node report, not a chain proof. |
| The node could not find this waiting trade | A named `no_such_order` refusal or core `OrderNotFound`. It might have traded, expired or stopped; do not infer which. |
| The node refused the stop | A recognized definite refusal. Show a remedy without converting it into success. |
| We did not send a stop request | The bounded action ended before its cancel request could be sent, or the review was no longer current. |
| We could not tell if it stopped | A lost, malformed, timed-out, future or mismatched reply after send. Do not automatically repeat the cancellation. |

7. Returning requests a fresh list. After a confirmed stop, hide any list older
   than the confirmed reply sequence while this panel remains mounted. Never
   use a missing row to create a success result. Do not invent a new balance.
8. Keep the entered Simple amount and side. Restore keyboard focus to the stop
   control if it still exists and is enabled, otherwise to the waiting panel.
   Existing Activity/history links remain available for further inspection.

## 2. Implementation requirements

- `WaitingTrades` owns the selected row separately from the live list. A poll
  removing that row must not remove a pending review or manufacture a result.
  Scope the selection and minimum known sequence to the full query identity:
  gateway, genesis, venue, wallet, key and market. Drop the selection if that
  identity changes.
- Only current successful reads may enable stop controls. Disable them while
  a read is in progress. Before acting after unlock, require exactly one row
  with that ID, a sequence covering it, and a timestamp less than 30 seconds
  old and not in the future. A partial list can establish a row's presence,
  but cannot establish the absence of other rows.
- A modal review blocks new Simple actions, view switching and hiding the
  panel, but must not disable or unmount itself through the parent's busy
  state. Keep the Simple draft intact on every close path.
- Use the existing local signing gate and venue cancel method. Recheck the
  mounted page, wallet, selected key object and current row before cancel
  signing and again before sending. A late unlock after closing, changing
  wallet/key, changing markets or changing node context cannot resume a write.
- Bound an explicit attempt to 15 seconds. Pass its abort signal to the cancel
  HTTP request. Race the deadline independently so a fetch implementation that
  ignores abort cannot leave the screen waiting forever. Abort does not recall
  a request already received by the node.
- The shared nonce/session read can finish after this deadline. The checks
  before cancel signing and sending still prevent that late read from sending
  a cancel. Do not claim every underlying authentication read was aborted.
- Allow only one send attempt from a review. Preserve the existing shared
  service's single fresh-nonce retry after a definite `bad_nonce` refusal,
  checking context again. Never retry transport errors or unknown results.
- Require exact cancellation evidence in `confirmedStop`. A 202, a logged
  request, `closed` with another reason, another order's result, an unknown
  effect or a later absent row is insufficient. Enforce this in the shared
  single-cancel service too, so Activity and Advanced cannot emit their success
  notification from an incomplete reply. Bulk cancellation is unchanged.
- Keep all new copy in `src/copy/stopTrade.ts` and run the copy checks. Use the
  existing focus-aware Sheet and the device unlock prompt.

## 3. Backend compatibility and decentralization

The base backend checkout is `738a2c50efc49c2319563958bbf38217831754b8`.
The fetched `origin/v0.6/sponsor-endpoint` at `07905b6` adds sponsor behavior
and named refusals, but does not resolve the withdrawal request-to-ID mapping
required by FC-06/V8. It was inspected without modifying the backend checkout
or its existing frontend-guide edits.

| Backend source | Contract used |
|---|---|
| `docs/engine/api.md` section 5.2 | `DELETE /orders/{id}`, proxy-signed cancellation; the order must belong to this account and still be waiting. `404` must not be called a successful cancel. |
| `engine/venue-core/src/matching.rs`, `apply_cancel` | Check signature, proxy, trading nonce and ownership, then close exactly that resting order with `CloseReason::Cancelled`. |
| `engine/venue-engine/src/gateway/mod.rs`, `render_effect` | Encode the exact result as `{"closed": id, "reason": "Cancelled"}`. |
| API sections 5.2 and 6 | Cancels can remain available while new orders are paused. They use the trading nonce space and may retry a definite stale nonce once. |

No new endpoint, server, database, wallet custodian or signing intermediary is
introduced. The browser uses its configured node and local device key. The
existing transport still signs the chain/venue-bound cancel payload. Status
and history links remain explicit; the optional waiting list is not an
authoritative history store.

The static IPFS build retains the same direct-node operation. Serving this UI
from a validator's isolated origin does not run the matching engine, turn node
reports into chain proofs or share a browser's keys with another origin.

## 4. Tests and self-review

Test-first evidence: the rendered stop-flow regression failed because no stop
control existed. The service-boundary tests also failed against the previous
implementation, which ignored abort and pre-sign/pre-send controls. Both are
now covered by the implementation.

Coverage includes exact IDs and receipt shapes; logged-but-unproven results;
wrong-order replies; missing rows; rejection versus uncertainty; one attempt
per review; paused new-order entry; draft and busy-state preservation; stale
node responses after confirmation; late unlock across wallet/key/market/node
changes; disappearing keys; timeout before versus after send; fetch ignoring
abort; unmount before a delayed send; signal propagation; and keyboard focus
when the originating row is removed.

Self-review corrections:

- A cancellation result cannot be stored only in its live row, since polling
  may remove that row. The review and result have independent, scoped state.
- Returning to an older node list could make a confirmed cancellation appear
  undone. Keep a sequence floor while the panel stays mounted.
- Reusing the parent's combined busy flag would unmount the stop dialog it
  just opened. Separate trade-form busy from waiting-trade management busy.
- A timeout alone cannot prevent a late nonce read from sending. Added checks
  at both signing and dispatch, with an abort signal for the actual HTTP send.
- The source button may disappear after confirmation. Added a focus fallback
  to the waiting panel, with a rendered regression test.
- TypeScript caught an insufficiently discriminated stage union. Split review,
  sending and result into separate cases before final validation.
- Older single-cancel callers treated any non-rejected reply as success. Added
  failing service tests, then applied the exact receipt check at that shared
  boundary. Incomplete results now remain uncertain for those callers too.
- Do not leave the reviewed remaining/held amounts on the result screen:
  they describe an earlier read and could look like current balances after a
  confirmed stop. Result screens retain the trade identity and evidence only.

Final validation on Node 22:

- Full preflight passed: 3,149 Vitest tests across 195 files, TypeScript, all
  repository guards, six IPFS package tests, and the production build.
- The production artifact check inspected 17 shipped files. Static IPFS build
  and verification passed with 20 verified files.
- The IPFS artifact records the tested working tree as containing uncommitted
  changes. It was not pinned or published.
- No live wallet transactions were sent. Live browser, runtime and independent
  host qualification remains as listed below.

## 5. Remaining qualification and scope

Run a real supported wallet against two independent compatible nodes, on hosted
and isolated IPFS origins. Test a partially traded order, a trade racing the
stop, paused new-order entry, a rate limit, locked device, delayed reply,
offline response, node change and navigation during a pending stop. Check
mobile layout, keyboard focus and screen-reader announcements. No live wallet
transaction or independent-host usability result is implied by unit tests.

The stop review, result and sequence floor are page/panel memory. They are not
a durable cancellation journal and do not survive reload, closing the panel or
moving to another origin. A sent request may still finish after navigation.
Use fresh reads and order/trade history to investigate; absence alone remains
insufficient evidence. A verified receipt or public-log path for durable
cancellation recovery and full filled/expired/cancelled tracking remains
FC-02 work. FC-06's withdrawal identity dependency remains open.
