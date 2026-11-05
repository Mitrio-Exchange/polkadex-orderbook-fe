# Frontend increment 9: resume older removal receipt searches

## Scope

Branch: `feat/ux-removal-history`, based on `3d9f291`, the merge of PR #8
into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Previously every removal status check searched only the latest 32 finalized
blocks. Once a receipt aged out of that window, repeating the check could
never find it. The page now saves its search position, continues through
older finalized history and offers a stop control. A successful historical
receipt still requires matching finalized access state before the UI says
the key was removed.

This extends receipt lookup without introducing a receipt server, asking for
another signature or treating a missing transaction as a failed transaction.

## Structured UX instructions

1. Keep an uncertain removal on the Trading accounts page. Show the key,
   explain that the result is unknown, and offer **Check removal status**.
   Keep a second removal disabled while this request needs attention.
2. Search directly through the configured chain node. No local trading key,
   fee estimate or wallet approval is needed for this read.
3. Read up to 16 finalized blocks per page. Save the public cursor after each
   completed page, then display how many chain steps in this range were read.
   Keep exact chain heights inside **Network details**.
4. A user-requested search reads up to 16 pages, or 256 block bodies. Stop
   earlier when a receipt is found, the range ends, a read fails or the user
   chooses **Stop search**. If more remains after the work limit, offer
   **Continue search**. Do not make the user click once per page.
5. Keep **Stop search** reachable during a failed storage refresh. Explain
   that stopping preserves the request and saved progress; it does not cancel
   the transaction. Stop issuing further history reads when cancellation is
   observed. A node request already in flight cannot be recalled.
6. On a reload or return to the page, show saved progress without starting a
   search. **Continue search** resumes from the next unread height. Never
   silently discard the cursor and repeatedly scan only recent history.
7. Use the following states:

   | State | Required message and next action |
   |---|---|
   | No new finalized history | Explain that new history is not ready; offer a later check |
   | Searching | Show progress and **Stop search** |
   | More history remains | Show the saved place and **Continue search** |
   | User stopped | Confirm only that the search stopped; keep the request |
   | Range ended without a receipt | Say no result was found in this range; offer a check for newer history |
   | Node cannot read history | Retain progress; explain the connection or older-history requirement |
   | Storage cannot save progress | Keep the request; report the storage problem without claiming success |
   | Exact finalized failure | Show the known refusal and offer **Done** |
   | Exact finalized success with current absence | Show the observed height and existing engine-lag explanation |
   | Exact finalized success with current linked access | Explain that the request ended but access exists now |

8. After a whole range has been searched, a later check starts at the latest
   finalized head and ends at the previous range's head. Read the new interval
   rather than repeatedly scanning the entire history. While an older range
   is incomplete, finish that range first.
9. Never conclude rejection from an absent key, an empty scan, an old request,
   a disconnected node or a timeout. Unknown requests cannot be dismissed or
   automatically resent. The one-minute fee review lifetime has no bearing
   on transaction expiry.
10. On wallet changes or page unmount, stop the active search. Late replies
    must not move a stopped cursor or change the new wallet's trading selection.
11. Preserve existing key files and backups. Historical recovery checks chain
    facts; it does not delete or synchronize keys across browsers or origins.

## Implementation contract

The version-1 public removal record gains an optional `history` object:

| Field | Meaning |
|---|---|
| `floorBlock` | Exclusive lower height of this search range |
| `headBlock`, `headHash` | Finalized head that anchors this range |
| `nextBlock`, `nextHash` | Next unread block in the backward ancestry walk |

Heights remain canonical decimal strings within u64, never JS floating-point
numbers. Decode only the listed fields and enforce
`beforeBlock <= floorBlock <= nextBlock <= headBlock`. Old records with no
history object still load. Invalid cursors block recovery and new submission
rather than erasing the outstanding request. No signed transaction, private
key, password or signature is added to the record.

Each page verifies the configured genesis through the existing access reader.
The receipt reader checks the finalized header's hash and height, then checks
saved anchor and cursor hashes against the selected node's canonical hashes
before resuming. Each fetched body's header must match the requested hash and
expected descending height. This is node-response consistency checking, not
independent consensus verification or a storage/trie proof.

The matching signed-extrinsic hash determines the transaction index. Read
`system.events` with the API at that historical block, and require exactly
one `ExtrinsicSuccess` or `ExtrinsicFailed` at its `ApplyExtrinsic` index.
Missing or conflicting outcomes stop the page; never skip that transaction
or borrow a neighboring transaction's success.

The controller persists a page under the existing wallet/chain/venue Web Lock.
It saves no progress from an aborted or failed page. A successful page is
therefore not reread after reload, while an interrupted page may be repeated.
The read budget remains 15 seconds per page, including access checks. Timeout
and user stop abort the reader's continuation; late RPC replies cannot write
to the recovery record. The signing and single-broadcast path is unchanged.

The post-submission check reads one page. Only an explicit status/continue
action runs the longer, bounded multi-page search. Opening the page, fee
refreshes and cross-tab storage notifications do not start that search.

## Backend compatibility and decentralized operation

| Verified source | Compatibility requirement |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `remove_proxy` | The exact transaction removes access; unrelated current absence cannot prove its result |
| `Accounts` and `ProxyOwner` storage | Read both at the current finalized observation before reporting access state |
| `engine/venue-core/src/state/v2.rs`, `ProxyRemoved` | Engine access follows chain ingress; do not claim waiting trades were cancelled |
| `docs/engine/deployment.md`, archive-node requirement | Historical event storage needs retained state; operators should provide a chain node that keeps the required history |
| Substrate chain RPC and historical `system.events` | Find block bodies and transaction-index outcomes directly, using the block's runtime metadata |

No backend API or pallet change is needed. A validator can serve the same
static frontend from IPFS and configure its own chain RPC. The search uses
neither the REST gateway nor a centrally hosted explorer/indexer receipt
service, and requires no cloud login or sponsor.

Operators must retain both the necessary block bodies and historical state.
The backend deployment guide already calls for archive state on the nodes its
roles read. Pruned, unavailable or malformed data stays an explicit failed
read, with the request and prior cursor intact. Changing RPC providers still
requires the same configured genesis and consistent saved canonical hashes.

Storage and Web Locks remain scoped to one browser origin. A different IPFS
origin does not receive this record automatically. This increment adds no
public-record export/import or node-selection UI. Configure the RPC through
the existing deployment settings; preserve the original origin when relying
on its saved recovery record. Private key backups are separate.

## Review the code in this order

1. `src/lib/account/removalHistory.ts`: strict public cursor format, bounds
   and search limits.
2. `src/core/utils/orderbookService/venue/removalReceipt.ts`: finalized
   ancestry pages, saved-hash checks, event matching and cancellation checks.
3. `src/core/utils/orderbookService/venue/deviceAccess.ts` and `service.ts`:
   bounded, cancellable reads and current finalized access observations.
4. `src/lib/account/deviceRemoval.ts`: durable progress, legacy record
   compatibility, no late writes after stop and unchanged single submission.
5. `src/core/hooks/useDeviceRemovalRecovery.ts` and
   `src/components/account/DeviceRemovalStatus.tsx`: bounded search action,
   stop on navigation, progress, continuation and explicit unknown states.

## Self-review findings and fixes

- Repeating a recent-only search cannot recover an older receipt. The first
  failing test now finds a receipt 96 blocks back through consecutive pages
  and verifies that no completed page was scanned again.
- A matching transaction with unavailable event data must not advance the
  cursor. The reader now fails that page and retains the previous saved place.
- A copied cursor is not evidence that it still belongs to the selected
  node's finalized chain. Canonical-hash, height and body-header checks now
  reject mismatched cursors and stale nodes before using that history.
- With no newer finalized block, the initial range is empty. A failing UI
  test caught the potential inverted height range. The page now shows a
  distinct waiting state instead of a zero-progress or backwards range.
- A failed storage refresh originally hid the Stop control while a lookup
  continued. A failing rendered test now keeps that control reachable.
- Stop and timeout can beat a slow node reply. Integration tests resolve
  the old reply afterwards and verify no cursor write or next history read.

## Validation

Tests were observed failing for the old history limit, missing progress
persistence, stop behavior, the empty-range display and the hidden Stop
control before their corresponding fixes. Real Polkadot Header, Phase,
Option and payment-info codecs exercise the external boundaries.

The service integration suite starts with a lost submission reply, reopens a
legacy record without progress, and finds its 100-block-old receipt across
new controller instances. It verifies one signature, one broadcast, no extra
fee query and no gateway fetch. Rendered hook tests cover continuation after
reopening, work limits, failures, wallet changes and stop/resume.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 141 files, 1,970 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed; 17 shipped files checked |
| IPFS production build and verification | Passed; 20 package files checked |
| `git diff --check` | Passed |

The IPFS build used fixture endpoints and recorded uncommitted source changes
in its manifest. No dependency or lockfile change was needed. Existing
dependency and bundle-size warnings remain. No live wallet transaction,
visual-browser qualification, IPFS pin or deployment is claimed.

## Remaining limits and next instructions

1. A dropped or never-included transaction can still remain unknown after
   every available block is searched. Add verified transaction-lifetime and
   nonce evidence before offering any replacement submission. Do not add a
   force-clear button or treat the fee-review clock as transaction expiry.
2. A very old request can require several bounded search actions. Progress
   persists, but this increment does not infer a result from missing history
   or launch indefinite background work. Newer receipts may wait until the
   current older range finishes.
3. Portable public recovery records and explicit node selection remain
   separate improvements for users moving between independent IPFS origins.
   Such imports must never authorize a signature or resend by themselves.
4. Scope edit/renewal and authoritative per-key usage remain separate work.
5. Qualify a real wallet, an isolated IPFS origin and an independent archive
   node with old success/failure receipts, missing event storage, reload,
   network timeout and stop during a slow read. Local tests and builds do
   not replace that deployment qualification.
