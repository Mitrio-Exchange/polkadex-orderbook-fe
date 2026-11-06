# Frontend increment 12: know when new trades are open

## Scope and outcome

Branch: `feat/ux-order-readiness`, based on `d22ce17`, the merge of PR #11
into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Previously, a user could review and sign an order before learning that new
orders were paused. Simple and Advanced now show public trading status before
the action. Both retain the draft while new orders are unavailable. The shared
service checks again before signing, even if the screen recently showed open.

This increment concerns the gateway's new-order gate. Device permissions,
market rules, balances and order receipts remain separate sources of truth.

## Structured UX instructions

1. Place **New trades** beside the trade action in both views. Include the
   same status inside Simple's review sheet. Let people see why they must wait
   without first trying an order or unlocking a key.
2. Start with **Checking if new trades are open...**. Read the configured
   gateway's public `GET /v1/healthz`. This read needs no wallet, trading key,
   session token, sponsor or transaction.
3. Use the published flags. `fatal: true` means stopped, including an
   inconsistent response with `order_entry_open: true`. Otherwise a false
   entry flag means paused; a true flag means open. Do not invent a threshold
   for `chain_lag` or a permission rule from `role`.
4. Say **New trades were open at the last check.** This is an observation,
   not a guarantee that the next order or this particular key will work.
5. Say **New trades are paused. Check again in a moment.** for a known pause.
   For fatal status say **This exchange has stopped taking new trades. Check
   again later.** Do not speculate about operators, votes or repair deadlines.
6. If the request fails, stalls, returns HTML or has malformed fields, say
   **We could not check if new trades are open. Try the check again.** Keep a
   failed read distinct from a known pause and discard cached open status for
   the purpose of enabling new orders.
7. Offer **Check again** beside the status. While refreshing, show **Checking
   again...** and disable duplicate checks and new-order actions. Never replay
   a trade when this read succeeds.
8. Refresh every 10 seconds while the page is active, on focus and reconnect. Give a
   public read five seconds including response-body decoding. Request
   `cache: no-store`; abort it when the form leaves. Do not retry a failed
   request in a tight loop.
   Run the bounded read even when the browser reports offline, so the user
   receives a failure instead of a check queued indefinitely until reconnect.
9. Expire a check 15 seconds after its start, not after a delayed response.
   A future timestamp after a clock rollback is also unusable. Say **This
   check is old. Check again before you trade.** Use a timer and focus checks
   so an idle form cannot keep displaying an old approval.
10. Disable the new-order button unless status is fresh and open. Keep the
    amount, price and side editable. Keep Connect Wallet and Add funds
    navigation available when their existing conditions apply. A health read
    must not clear input, change the selected key or open a wallet prompt.
11. If status changes while Simple's review is open, keep that review and its
    Back action. Block confirmation until status is usable. Check the current
    cache and clock both before requesting unlock and when its held callback
    resumes; do not trust the callback's old render. A callback whose form
    unmounted cannot place an order.
12. At the service boundary, acquire the existing order lock and reject any
    unresolved previous order first. Validate order fields, then make a fresh
    public check before obtaining the signing key or allocating a nonce. If a
    session/nonce read outlives the check, check again before the order
    signature. A session signature may already have opened that read session;
    it is not an order signature.
13. If this preflight blocks the order, say **Your trade was not sent.** and
    name the check failure, pause or stopped state. No order body has been
    signed, journaled or submitted by that failed attempt. Simple's **Try
    again** returns to the retained draft; another confirmation is required.
14. Preserve the distinction after submission. A lost order response can mean
    the order traded. Keep the signed-request journal and existing recovery
    flow; never convert that transport failure into a preflight refusal.
    Existing retries of a definite stale-nonce refusal remain unchanged.
15. Apply this gate only to new orders. Cancellation, cancellation of all
    orders, recovery, funding and withdrawal paths keep their existing checks.
    Keeping an action available is not a promise it will succeed when fatal
    status, permissions or network connectivity prevent it.
16. Keep all sentences in `src/copy/orderReadiness.ts`, with the fifth-grade
    copy checks. Use a text status as well as color and actual disabled
    controls. Advanced price and amount inputs must expose their visible
    labels to assistive technology.

## Backend compatibility

| Backend source | Contract used |
|---|---|
| `engine/venue-engine/src/gateway/mod.rs`, `healthz` | Public health route under `/v1`; HTTP 200 alone does not mean order entry is open |
| `engine/venue-engine/tests/audit_protocol.rs`, `public_healthz_has_five_fields_only` | Real response has `role`, `last_ingress_nonce`, `chain_lag`, `order_entry_open`, `fatal` |
| `engine/venue-engine/src/gateway/venue.rs`, `EntryGates::of` | New orders require `order_entry_open && !fatal`; cancellations have their own `!fatal` gate |
| Existing order, authentication and nonce routes | No signed payload, signing domain, nonce-counter or order-receipt changes |

No backend changes are required. Health reports the receiving gateway's
observation. It does not prove finality, identify a trustworthy operator,
establish that a newly registered key reached the engine, or establish a
remaining daily allowance. Backend order admission remains authoritative if
conditions change between the check and the write.

## Decentralization and IPFS

Use deployment settings for the existing venue gateway. An independent
validator can serve the static frontend and configure its own compatible
gateway and chain endpoints. This feature adds no central status website,
database, server-rendered route, provider list or cloud identity requirement.

The health request goes directly from the browser to that configured gateway.
Operators must permit the actual frontend origin in their gateway's CORS
configuration and expose compatible secure endpoints. IPFS carries static
files, not a live health answer; a build must not embed a current status.

Keep the status cache in memory and scope it by gateway, genesis hash and venue
ID. Do not use another host's healthy response to authorize writes to this
gateway. There is no silent provider failover or runtime trading-gateway
selector in this increment. Another node can disagree; this health observation
is not consensus verification. Private keys and signatures never enter a
health request. Existing origin-scoped order recovery limitations still apply.

## Self-review findings

- Initial failing service tests demonstrated that the old path signed and
  sent orders despite paused, fatal or unreadable health. The check now occurs
  before those actions, and tests verify no order journal is created.
- An open UI result can outlive a slow unlock or nonce read. The hook consults
  the current cache and clock when a held callback resumes; the service checks
  again if nonce loading ages its observation. Idle-tab expiry is timer-tested.
- The real Advanced form exposed no accessible names for its price and amount
  inputs. The rendered readiness test found this; both now use their existing
  visible label as the accessible name.
- Failed refreshes can leave cached data in the query client. Explicit failed
  and checking states prevent that old data from enabling an order.
- The query library's default offline behavior queued the read indefinitely.
  A failing hook test reproduced the endless loading state. The bounded read
  now runs while offline and refreshes public status on reconnect.
- The first copy used "venue", which the Simple-copy rules reject. It now
  uses "exchange". Review also replaced an undefined warning color with the
  existing theme color and made the hook's state union explicit for TypeScript.
- The current trader hook captures a selected wallet/key in an immutable
  memoized object; order fields are computed before the new health wait.
  This read adds no mutable form-payload reference to the signed order.
- These checks do not promise cancellation success during fatal status or
  infer chain closure and emergency exits. The main UX guide now separates
  those future flows from what public health can establish.

## Validation and remaining qualification

Validation completed with Node 22.23.4 and the repository's example environment:

- Full `scripts/preflight.sh`: all guards, TypeScript, 150 Vitest files with
  2,143 tests, six Node IPFS package tests and the hosted build passed.
- Hosted artifact check: 17 shipped files passed.
- `scripts/build-ipfs.mjs` with `.env.ipfs.example`, followed by
  `scripts/verify-ipfs.mjs`: 20 package files passed. This used fixture
  endpoints and the uncommitted source marker; it was not published.
- `git diff --check`: passed.

Focused tests cover actual rendered forms, public payload
parsing, five-second deadlines, cancellation, stale clocks, no-sign/no-submit
preflight failures, delayed nonce loading, unchanged cancellation and uncertain
post-submit results. The original service/UI failures and the later offline
loading failure were observed before their fixes. Existing dependency-version,
React Router, Rollup annotation/eval and large-bundle warnings remain advisory.

Release qualification still needs a real browser with the deployment's CORS,
secure gateway and wallet, including pause/reopen while reviewing, an offline
check, a delayed unlock and a lost order reply. This increment does not claim
a usability study or live trade test. Device-limit editing, key-to-engine
catch-up, generalized endpoint choice and the remaining Simple-view follow-ups
stay on the roadmap.
