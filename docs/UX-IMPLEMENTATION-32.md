# UX increment 32: keep stop requests across reload

## 1. Scope and user path

Advance FC-02 from increment 31 at `e536478`. A stop request and its exact
receipt must not disappear just because the user reloads or closes the waiting
panel. Unknown results remain unknown; this increment does not complete FC-02.

1. Choose **Stop trade**, review the order, and choose **Stop the rest** as in
   increment 31. Before dispatch, save the order number and attempt reference
   in this browser, scoped to the main wallet, chain and venue.
2. On return to Simple, **Saved stop requests** appears below the waiting
   panel, even when that panel is closed. It includes requests from every
   market in this wallet's venue, identified by their exact trade number.
3. An exact saved cancellation receipt reports what the node said. A definite
   refusal or a request stopped before dispatch has its own result. **Close
   saved result** acknowledges these known results without unlocking or sending
   another request.
4. An unknown request stays visible. **Check this trade** explicitly reads the
   configured node's recent account orders. Unlock the local key if needed.
   This creates only a read session; it never sends a cancel.
5. Show the observed order state and the time checked. Waiting, all traded,
   closed, and unknown have separate wording. A closed history row has no
   reason; it cannot establish that this stop request worked.
6. A failed read remains an error. An absent, ambiguous, or too-old row leaves
   the request unresolved. There is no automatic check, resend, or option to
   erase an unresolved record through this panel.

The Simple amount and side stay intact. A new order's review disables recovery
actions and aborts active recovery reads. The existing device page is offered
when a key must be restored. Saved results can still be acknowledged without
that key.

## 2. Persistence and request boundaries

- The shared single-cancel service records every caller, including Advanced
  and Activity. A browser Web Lock coordinates the wallet/chain/venue journal
  across tabs. It is exclusive and never queues a second user's action.
- Record public metadata only: an attempt UUID, order number, time, state,
  exact successful reply, and acknowledgement. No key, signature, session token,
  node URL or reusable signed cancel is persisted in this journal.
- Persist before dispatch. Failed or corrupt storage blocks a new single
  cancellation. Failed persistence after dispatch cannot become success.
- An unresolved request blocks another single cancel for the same order even
  after reload, device-key change or a change to a compatible node. Other
  orders can still be stopped after the active lock is released.
- A known successful receipt also prevents a repeat while retained. A definite
  refusal or unsent request permits a fresh reviewed attempt, with a new UUID.
  Results cannot update a replaced attempt.
- Preserve the existing single fresh-nonce retry only after a definite
  `bad_nonce` refusal. Keep one journal record across that retry. Transport
  errors, missing evidence and timeouts are never retried automatically.
- Bound the complete service operation to 15 seconds, including nonce reads.
  Race the deadline independently of fetch abort support so the browser lock
  is released. Check abort before signing, before dispatch and before accepting
  replies. Late callbacks cannot send or alter a saved result after this bound.
- Shared nonce/session reads may finish after a cancelled operation. They
  cannot resume cancel signing or dispatch. Explicit recovery uses a separate
  abortable read session, so a late read challenge cannot trigger authentication
  signing after navigation or cancellation.
- Bound recovery reads to 15 seconds. Bind held checks to the wallet, key
  object, node and current mounted action generation. Leaving and returning
  to the same context does not revive an old unlock callback.
- Retain at most 100 records. At capacity, retire acknowledged known results;
  never evict an unresolved or unread result to make space. If still full,
  block a new stop and explain how to close known results.
- Use retained receipt sequences as a minimum for waiting-list data across
  panel closes and reloads. A node serving an older list cannot make a known
  cancellation look undone. The sequence floor ends if its acknowledged record
  is eventually retired or the site's data is removed.

Bulk cancellation keeps its existing behavior and is not journalled by this
increment. These records do not coordinate a different browser or origin.

## 3. Backend contract and decentralization

Compatibility is grounded in the available backend checkout `738a2c5`:

| Source | Contract used |
|---|---|
| `docs/engine/api.md` section 5.2 | Single cancel identifies the original order by its creation sequence. A missing order's 404 is a refusal, not evidence of cancellation. |
| API section 6 and section 9 | `orders` is current resting state; `history` is a derived recent projection. History outcomes include `resting`, `filled`, `closed`, and `rejected`. Closed has no specific reason. |
| API section 6 pagination notes | Offset pages resting orders, not older history. Recovery asks for at most 500 recent history rows; server caps may reduce that range. |
| Existing `src/venue/wire.ts` schemas | Parse authenticated account responses and exact write effects at the transport boundary. Check account identity before showing an observation. |

No endpoint or backend behavior is invented. No hosted database, custody layer,
central recovery service or key upload is introduced. Reads go to the user's
configured compatible node. Saved replies and fresh history are node reports,
not independently verified chain evidence. The same behavior runs in the static
IPFS build on isolated origins.

Network access was unavailable during this sprint, so the backend contract and
integration base could not be refreshed from GitHub. This branch starts from
increment 31's local commit. V8's withdrawal identity dependency remains open;
no withdrawal-ID inference was added.

## 4. Test-first evidence and review

Tests were written and run before each behavior change:

- Journal tests initially failed because persistence did not exist. Service
  regressions demonstrated that the previous service dispatched despite a
  failed durable write and exposed no records after a lost response.
- Rendered regressions failed for saved requests after remount, repeat-stop
  prevention, and receipt sequence floors after panel reopening.
- Held-callback regressions exposed a stuck button after abort and a callback
  revived by leaving and returning to the same node. Both now pass.
- A service regression showed a late read challenge still creating a session
  after cancellation. Recovery now uses an isolated abortable session.
- A service regression showed an ignored fetch abort holding the browser lock.
  The complete cancel now has an independent deadline and rejects late results.
- Coverage includes storage corruption/full storage, scope changes, missing
  keys, exact receipts, wrong-account reads, same-origin storage events,
  stale nonces, refusals, missing or duplicate rows, and read failures.

Validation uses Node 22.23.4 with the existing compatible simdjson library in
the local test process. No system runtime files or repository dependencies were
changed. Final validation:

- Full preflight passed: 3,224 Vitest tests across 197 files, TypeScript, all
  repository guards, six IPFS package tests and the production build.
- The production artifact check inspected 17 shipped files. Static IPFS build
  and verification passed with 20 verified files.
- The IPFS artifact records the tested working tree as containing uncommitted
  changes atop `e536478`. It was not pinned or published.
- No live wallet transaction was sent.

## 5. Remaining work

An exact receipt lost with the original response is not recovered from recent
history. Verifiable public-log lookup or a compatible exact receipt read path
is still needed to resolve that uncertainty. Do not treat a newer nonce, an
absent row, a generic closed outcome or a browser reload as a failed request.

Portable public recovery files, full filled/expired/cancelled history and
independent verification remain FC-02/FC-09 work. This journal retains public
local metadata, not an archive or a portable request-proof bundle.

Qualify with real supported wallets, two compatible independent nodes, hosted
and isolated IPFS origins. Include reload during send, another tab, missing
storage/Web Locks support, lost replies, paused trading, partially traded
orders, rate limits, node changes, keyboard/screen-reader behavior and narrow
layouts. Automated tests do not establish those live results.
