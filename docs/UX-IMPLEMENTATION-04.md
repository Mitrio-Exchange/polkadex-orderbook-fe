# Frontend increment 4: keep uncertain trades recoverable

## 1. Scope and review order

Branch: `feat/ux-trade-recovery`, based on increment 3 at `bddb345`.
This is a local frontend implementation using the existing venue API. It adds
no server, custody service, login, sponsor requirement or hosted recovery store.

Review these files in order:

1. `src/venue/orderJournal.ts`: versioned local request record, same-origin
   tab lock, complete-reply checks and history correlation.
2. `src/core/utils/orderbookService/venue/service.ts`: save before POST, keep
   uncertainty, reject a competing submission, and expose read-only recovery.
3. `src/core/hooks/useOrderRecovery.ts`: storage-change updates and isolation
   when the selected wallet changes during a check.
4. `src/components/trading/OrderRecovery.tsx`: the real Trade and Activity
   panel, its reference, status action and source disclosure.
5. `src/copy/orderRecovery.ts`: shared simple-language copy and remedies.

## 2. Enforce this submission sequence

1. Acquire a Web Lock for the main wallet, chain genesis and venue id. Use
   `ifAvailable: true`; do not queue a second click or tab behind the first.
2. Read the local record. Block new orders if it is unresolved or unreadable.
   Both Simple and Advanced use this service. Cancellation and withdrawal
   methods do not use this gate and remain available.
3. Validate the reviewed order terms and obtain the account's next trading
   nonce. Generate a cryptographically random 16-byte `client_id`.
4. Sign the request and save its exact body locally before POST. The saved
   body contains the account, trading key address, market, side, order terms,
   nonce, reference, expiry and signature. Do not store the private key here.
5. If the initial save fails, do not send. If saving a reply fails after sending,
   leave the original pending record and show uncertainty.
6. Clear the pending state only for a known refusal or consistent complete
   reply. Acceptance by itself is insufficient: validate fills and remaining
   quantities, immediate-order rules and limit-price bounds. Unknown effects
   and incomplete or contradictory replies stay unresolved.
7. Keep the existing single fresh-nonce retry only for a definitive gateway
   `bad_nonce` refusal. Save the newly signed request before that retry. Never
   retry a transport failure, malformed reply, log failure or unknown result.

The record retains the latest request for this wallet/chain/venue. A later
explicit order may replace a resolved record. It cannot replace an unresolved
record. This is a recovery record, not an archive of every trade or a replay queue.

## 3. Recover without replaying

1. On Trade or Activity, read the record locally. A pending request appears
   after reload and after another tab changes storage. No automatic trade-status
   request, order submission or wallet prompt occurs on mount.
2. Show **Check your last trade**, explain that the result is unknown, and
   place the reference under **Request details**. Offer **Check trade status**
   and **View history**. Do not offer an unresolved request a dismiss/retry action.
3. When asked, read the selected main wallet's `/v1/orders` history. A read
   session can require the local trading key to be unlocked and authenticate
   that session; it never signs or POSTs a new order.
4. Request up to 500 recent history rows. The gateway clamps this to its
   configured cap. Verify the returned main wallet before matching anything.
5. Require exactly one row with this reference, and matching market, side,
   quantity, price, time in force and post-only flag. A duplicate reference is
   ambiguous even when only one row has matching terms. Reject impossible
   sequence ordering. Do not resolve from a higher nonce or missing row.
6. Label a match **We found a matching request in the node's history** and
   state that it is the selected node's report, not a chain proof. For a
   historical resting placement, direct the user to current history instead
   of claiming it is still open. Do not invent net amounts or fees from the
   history row. A matching observation is saved and can then be dismissed.
7. Keep unsuccessful checks pending. If the user switches wallets during a
   check, never display the old wallet's late result under the new wallet.

## 4. Backend compatibility and decentralization

Checked against the local `mitra-venue` baseline at
`738a2c50efc49c2319563958bbf38217831754b8`:

| Backend behavior | Frontend consequence |
|---|---|
| `client_id` is 16 bytes, echoed and not interpreted | Use it as correlation only; do not promise idempotency or uniqueness enforced by the engine |
| `RecordedOrder::view` includes original order terms and placement outcome | Match all available terms; do not treat a resting placement as current order state |
| `/orders` history is bounded; offset pages open orders, not all historical rows | Missing history stays unresolved; repeated empty reads do not prove failure |
| `nonce` is a main account counter | A higher counter alone does not identify which request used it |
| Writes return effects and `rejected` | Check the complete outcome before reporting placement or nothing traded |
| Auth sessions bind a key to its main wallet | Reuse the existing private-read flow and verify the main in the returned page |

Source locations: `engine/venue-engine/src/gateway/api.rs`,
`engine/venue-engine/src/gateway/mod.rs`,
`engine/venue-engine/src/journal/mod.rs`, and `engine/venue-core/src/request.rs`.
No optional sponsor or order-outcomes release is assumed deployed.

Storage and locks belong to the browser origin. This works with a static
frontend and requires no central coordination service. It does not synchronize
different devices, IPFS subdomain gateways, or origins. A missing local record
on a new origin says nothing about unresolved requests made elsewhere.
The pending panel explicitly tells users to keep using the same site for its check.

The signed body is an authorization, not a harmless diagnostic blob. Keep it
on the user's device. Do not upload it to analytics or automatically attach it
to support reports. Only the reference and market code are exposed in this UI.

Web Locks and writable local storage are required for a new submission.
Unsupported or insecure browser contexts fail closed with a visible remedy;
there is no unsafe single-tab fallback. Qualify wallet browsers and IPFS gateways
against these capabilities before deployment.

## 5. Validation and remaining work

The new tests first reproduced loss of recovery state across restart, sending
when storage failed, and a false no-fill result from an acceptance-only reply.
Regression coverage also includes concurrent tabs, post-send storage failure,
duplicate references, altered terms, wrong fill quantities, limit-price breaches,
failed reads, account switching, UI integration and copy readability.

Local validation with Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 125 files, 1,667 tests passed |
| `tsc --noEmit` | Passed |
| Repository guards | Passed |
| Production build | Passed; existing dependency and chunk-size warnings remain |
| `git diff --check` | Passed |

The test suite uses protocol fixtures and simulated tab locks; no live wallet
trade or real multi-browser financial test was made.

Next steps:

1. Add durable exact-result lookup or verified canonical archive replay before
   promising resolution of every missing result. This frontend cannot prove
   non-execution from bounded history. It intentionally keeps new orders paused
   for that wallet while an unresolvable request remains pending; clearing
   storage is not a recovery procedure.
2. Add verified provider selection and failover. A node report is not independent
   verification. Do not automatically replay writes when switching providers.
3. Complete IPFS packaging, relative assets, deep-link routing and release/pinning
   instructions. Design explicit recovery continuity across origins without
   central custody or a mandatory hosted synchronization service.
   Follow-up: [increment 5](UX-IMPLEMENTATION-05.md) implements the static build,
   routing and package checks. Cross-origin recovery and live qualification remain.
4. Finish device scope management and pending setup recovery from increment 3.
5. Test with live wallet browsers, two real tabs, a dropped HTTP reply, a node
   restart and a static independently hosted frontend before release.
