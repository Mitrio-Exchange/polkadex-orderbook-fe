# Frontend increment 13: keep drafts when switching trading views

Follow-up: `UX-IMPLEMENTATION-24.md` implements explicit **Set my price** draft
conversion. The ordinary view switches still keep independent drafts as
described here; only the reviewed handoff can replace the Advanced draft.

## Scope and outcome

Branch: `feat/ux-trade-drafts`, based on `c261e20`, the merge of PR #12 into
`venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Previously, switching between Simple and Advanced unmounted the form and lost
the typed amount, price and side. Returning to Trade always chose Simple.
Both views now retain their own drafts for the current market visit and
wallet/key context. A deliberate view choice is remembered on this site.

This implements draft retention and view preference from the roadmap. Direct
conversion of a Simple spending budget into an Advanced coin quantity remains
a separate feature requiring a fresh quote and explicit review.

## Structured UX instructions

1. Default to Simple for a new visitor. Accept only `simple` or `pro` as a
   stored view choice; missing, invalid or obsolete values use Simple. Never
   parse a stored object as form state or a pending action.
2. Save a deliberate switch from either the header control or **Advanced
   view**. Do not require a wallet, signature, backend call or cloud login to
   remember this visual preference. Expose the active button's pressed state
   to assistive technology.
3. Keep two drafts in page memory. Simple owns typed text and side. Advanced
   owns amount, price, side and order type. Retain raw typed text, including
   decimal separators and incomplete input; switching views is not validation
   or permission to round a number.
4. On the first visit to either form, show its normal empty draft. On a return
   within the same context, restore that form's inputs. Keep an Advanced
   price even when its Market tab temporarily hides the price field.
5. Place this explanation below the market bar: **Each view keeps its own
   draft. Drafts clear when you leave or change wallets or keys.** Reopening
   a form never opens its previous review, unlock dialog or result sheet.
6. Recalculate a Simple quote from current market data and balances. Mount the
   active form's readiness check normally. A preserved number is a draft,
   not a preserved price guarantee, permission or approval to submit.
7. When the first wallet connects, retain the draft. Likewise, retain it when
   that wallet gets its first selected trading key. This preserves the
   existing promise that a user can type before connecting.
8. When an existing wallet/key is changed or cleared, discard both drafts and
   transient form state together. Apply the same reset when the route's market
   changes. Reloading or leaving Trade also clears drafts. Do not keep an
   in-memory collection of drafts from previous wallets or markets.
9. Keep only the view preference across those resets. In-flight callbacks from
   the old form remain attached to its old context and cannot clear the new
   wallet's inputs. Existing readiness guards prevent a held unlock action
   from submitting after its form unmounts.
10. Hold the current view while Simple shows a review, sending step or result,
    and while Advanced is unlocking or sending. Disable the header view
    controls and Simple's Advanced link. Say **Finish or close this trade
    step to switch views.** Keep the existing appropriate Back, Done, recovery
    and unlock-cancel paths; do not add a second confirmation.
11. Freeze Advanced's side, type, amount and price inputs while unlocking or
    sending. Ignore book-price selection during that interval. Keep the
    requested trade's values stable until it finishes or unlock is cancelled.
    Prevent another submission while the first call is pending.
12. On an Advanced success, clear its amount as before. On failure, retain
    its draft and use the existing error/recovery path. Simple's Done clears
    its amount; Back and eligible Try again actions retain it. Neither result
    changes the other view's independent draft.
13. Store only the literal view name under the versioned key
    `orderbook.trade-view.v1`. Do not write amounts, prices, addresses, secrets,
    sessions, signatures, review state or pending actions to this preference
    or to session storage. Keep the existing order journal separate.
14. Handle blocked storage access, failed reads and quota errors. Continue
    switching views in memory and explain: **Your view choice may reset when
    you return. You can still switch views here.** A later explicit successful
    save clears the preference error. Do not retry writes in a loop.
15. Never copy a Simple buy's raw number into Advanced Amount. For example,
    a `30 USDT` budget is not a `30 PDEX` order. A conversion feature must
    specify the source amount, resulting base quantity, price, order type and
    time in force before the user accepts it.

## Backend compatibility and decentralization

| Source checked | Consequence for this increment |
|---|---|
| `engine/venue-engine/src/gateway/api.rs`, `OrderTypeBody` | Limit price uses quote smallest units per lot; quantity is base smallest units. Market orders also take base quantity. These cannot be copied from a spending-budget field as raw numbers. |
| Same module, `OrderBody` | Market, side, signed body and correlation fields remain in the existing order service. Preferences carry none of them. |
| Frontend `service.ts`, `orderFields` | Existing exact unit validation and default GTC behavior for Advanced limits remain in place. |
| Frontend `SimpleTrade.tsx`, `useSimpleOrder` | Simple still derives a capped limit IOC from its spending/coin amount and current quote. |
| Increment 12 readiness and increment 4 recovery | Every actual order still uses those gates, locks and durable uncertain-result handling. |

No backend migration or endpoint is introduced. Draft retention happens only
in React memory. The view choice lives in the browser's origin-scoped storage;
independent validators can serve the same static frontend on IPFS without a
central preference or session server.

Different IPFS gateway origins can have different preferences. Do not promise
cross-origin or cross-device synchronization, and do not transmit wallet
identity to synchronize this preference. Blocking storage affects preference
durability only; existing storage requirements for actual order recovery still
apply when the user trades.

This does not persist trade drafts across reloads or recreate signed requests.
Already submitted requests retain their existing recovery journal. A market,
wallet or view change is never an instruction to resubmit one.

## Self-review findings and fixes

- Eight rendered failures initially showed lost drafts, forgotten view choice,
  cross-wallet/market reuse and view changes allowed during an active trade.
  Draft state now lives above the two alternate forms, inside a context that
  resets the drafts and transient form state together.
- The first context key reset on every identity change. A new failing test
  showed it erased input when the first wallet connected. Reset now requires
  a market change or replacement/clearing of an existing wallet or key.
- A preference write failure must not choose Simple again during a wallet
  change. The chosen view belongs to the page, independently of the reset
  draft context, and continues to work without durable storage.
- A late old-wallet response could clear a newly selected wallet's draft if
  both shared one mutable draft store. The rendered regression verifies that
  the old callback cannot change the new context's amount.
- A restored view had no accessible selected state. A failing rendered test
  caught this. Segmented controls now expose `aria-pressed` for their current
  choice, including the view switch and Advanced Buy/Sell controls.
- Review/unlock/submission state must not be restored like plain inputs.
  These remain inside the active form. View changes wait for the current step
  to finish; changing context unmounts its held action and resets inputs.
- The backend's distinct price and quantity units make raw cross-view copying
  inappropriate. This guide narrows the completed roadmap item to independent
  draft retention and records explicit conversion as remaining work.

## Validation and remaining qualification

Validation completed with Node 22.23.4 and the repository's example environment:

- Full `scripts/preflight.sh`: all guards, TypeScript, 152 Vitest files with
  2,169 tests, six Node IPFS package tests and the hosted build passed.
- Hosted artifact check: 17 shipped files passed.
- `scripts/build-ipfs.mjs` with `.env.ipfs.example`, followed by
  `scripts/verify-ipfs.mjs`: 20 package files passed with fixture endpoints
  and an uncommitted source marker. Nothing was published.
- `git diff --check`: passed. Existing dependency-version, React Router,
  Rollup annotation/eval and large-bundle warnings remain advisory.

Tests cover the actual Trade page, independent units, both switching
controls, local-only persistence, wallet/key/market changes, first connection,
preference storage failures, loading a saved Advanced view, held review and
unlock actions, one submission, and old-wallet responses.

Real-browser qualification remains for narrow and wide screens, keyboard and
screen-reader navigation, wallet connection/unlock, blocked browser storage,
and both IPFS path and subdomain origins. No live trades or IPFS publication
are part of this increment. Explicit cross-view conversion, Set my price,
post-trade balances and funding-amount handoff remain future work.
