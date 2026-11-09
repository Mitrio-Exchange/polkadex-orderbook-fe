# Frontend increment 18: saved deposit recovery

## Scope and outcome

Branch: `feat/ux-deposit-recovery`, based on `87db0fe`, the merge of PR #17
into `venue/api-scope-reasons`. PR #17's CI passed. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

Increment 17 explained uncertain transfers while their page stayed open. A
reload lost that context, and another tab could open a fresh deposit form.
This increment saves a deposit's public identity before broadcast, blocks
another deposit in the same wallet/deployment scope, and restores a recovery
screen after navigation or reload on the same origin.

One explicit check searches up to 256 finalized blocks in saved batches. It
never signs or resends the deposit. A matching transaction and exact receipt
can resolve it; missing history or an unchanged balance cannot.

This increment covers wallet-to-trading deposits. Withdrawal request recovery,
claim tracking, cross-origin request files and choosing another archive node
remain separate work. An unresolved deposit does not block sending existing
trading funds back to the wallet.

## Structured UX instructions

### 1. Guard the operation before opening the wallet

1. Keep the existing explicit submit, exact amount/capacity checks and entered
   amount fee quote. No saved request is an instruction to send automatically.
2. Acquire an exclusive browser Web Lock before preparation or wallet signing.
   Use the configured genesis hash, venue ID, normalized runtime pallet name
   and canonical wallet identity as the scope. All coins share this deposit
   scope. Do not include endpoint URLs in its identity: changing a node must
   not make an existing request disappear.
3. Acquire the lock without waiting in a queue. If another tab holds it, explain
   **Another tab is working on this transfer. Check that tab first.** Hold it
   through preparation, signing, saving, submission and outcome recording.
4. If Web Locks are unavailable, stop before the wallet and explain the browser
   limitation. Do not replace it with a racy localStorage lease. Read-only
   access to saved details still works, while search/acknowledgement also need
   the shared lock because they update the record.
5. Read the existing record under the lock. Any unacknowledged deposit, including
   a known result, must be reviewed first. Unreadable, malformed or oversized
   data is an error, never an empty record or permission to start again.
6. Check that storage can write and read back a temporary marker before opening
   the wallet. Remove that marker. Check the real saved record again at the
   broadcast boundary; the early probe alone does not establish durability.

### 2. Save only public identity before broadcast

1. Within the existing ten-second preparation deadline, obtain a finalized
   chain head and its header. Check the configured genesis hash, header hash
   and configured pallet's exposed `VenueId`. Record both height and hash as
   the lower search anchor. Do not take the account's balance as a receipt.
2. Build the exact deposit and ask the selected wallet to sign it. Preserve the
   live page/account guards from increment 17 before signing and sending.
   Leaving during a delayed wallet response must not cause a later broadcast.
3. After signing, save the public transaction hash, wallet, asset ID, positive
   u128 units, display decimals/ticker, creation time and finalized anchor.
   Start its outcome as unknown. Whitelist fields; never store the signed
   extrinsic bytes, wallet signer, private keys or signatures in this record.
4. Read the saved text back and require an exact match before calling send.
   A failed or silent storage write stops broadcast. A wallet refusal before
   this point creates no pending deposit record.
5. Send once using increment 17's bounded subscription and exact receipt matcher.
   Keep missing/contradictory events, lost sockets and timeouts unresolved.
6. Save a matching finalized success or definitive extrinsic failure. If saving
   the post-send result fails, retain the earlier pending record and recover
   by reading history. Do not turn this storage failure into a safe retry or
   clear the record to make the form usable.

### 3. Restore a useful screen without prompting the wallet

1. On entering wallet-to-trading, read the local record before enabling the form.
   Show **Checking for a saved transfer...** while reading. Subscribe to storage
   events from other tabs and this tab's saves; refresh local state on focus.
2. Restore **Saved transfer to trading**, the exact amount and coin, and the
   transaction reference. Keep the reference selectable with the existing copy
   action. Show the original wallet under **More details**.
3. For an unknown result, say **We still need to check this transfer. Do not
   send it again.** Offer **Check this transfer** or **Keep searching** when an
   unfinished range already exists. No resend, reset or pending-record deletion
   action belongs on this screen.
4. Explain persistence and its boundary: **This site keeps your transfer details
   in this browser, even after a reload.** Also say **Other sites and browsers
   do not share this record. Do not send it again there.**
5. On a failed local read, show the failure and **Read saved details again**.
   Do not enable another deposit from an unknown storage state. Keep a link to
   **Move trading funds to your wallet** available even here.
6. A saved deposit must not trap the user away from withdrawal controls. Link
   to the existing transfer route with `direction=to-funding`; preserve both
   hosted routes and IPFS hash routing. This link never clears the deposit.

### 4. Search finalized history with bounded work

1. Start search only after an explicit click. Reconstructing the page reads
   local data; it does not automatically scan the chain or open the wallet.
2. Recheck this node's genesis hash, pallet venue ID and finalized head. Verify
   the saved lower anchor against the node's canonical hash at that height.
   Reject a node behind the saved search or one with inconsistent anchors.
3. Walk finalized ancestry backwards in pages of at most 16 blocks. Verify
   each block's height and header hash. Persist the next unread height/hash
   and the searched range after a complete page. Recheck both saved range head
   and unfinished cursor against canonical hashes before resuming.
4. Each click processes at most 16 pages, or 256 blocks, and yields between
   pages so the UI can paint progress and accept **Stop search**. Bound each
   entire page, including readiness and body/event reads, to ten seconds.
5. Require exactly one matching transaction hash. Check that the transaction
   is signed by this wallet and is this pallet's `deposit` call with the exact
   asset and amount. A matching hash on an unrelated call must not clear the
   saved request.
6. Read system events at that block using its runtime metadata. Reuse the exact
   event matcher: the matching ApplyExtrinsic phase, one system success and one
   matching `Deposited` event establish confirmation. An unambiguous finalized
   system failure establishes refusal. Missing or conflicting evidence keeps
   the request pending; do not advance past that matching transaction.
7. If a range ends without a match, say **No match in the records checked so
   far. This does not mean the transfer failed.** Keep checking available.
   Later checks search newly finalized history after the completed range.
8. A failed/pruned read preserves the last successfully saved cursor and offers
   another check. Stop cancels the current read, keeps completed pages, and
   never cancels or reverses the submitted transfer. A partly read page may
   be read again; it must not be silently skipped.
9. Deduplicate search clicks immediately. Abort and ignore late work after a
   wallet change or unmount. Old controls must not write into the new wallet's
   cache or clear its record. Another tab may safely continue saved progress
   under the same scope lock.

### 5. Resolve only what was established

1. For the exact finalized deposit, show increment 17's network confirmation
   and separately check the configured trading node's public progress. Continue
   attributing the latter to that node; recovery does not create a signed
   per-wallet trading-credit proof.
2. Match stored and current wallets by account bytes at the journal boundary.
   Use the current display address for the existing node-progress UI guard,
   so a different SS58 presentation cannot make the same wallet's check fail.
3. Require **Done with this result** to remove a known saved result. Under the
   shared lock, verify that the transaction still matches, its outcome is
   resolved, and removal succeeds. A pending result cannot be acknowledged.
4. Acknowledgement allows a fresh explicit deposit form; it never sends the
   previous amount again. Keep any acknowledgement failure visible alongside
   the saved result. No elapsed-time, balance-equality or empty-history rule
   may remove an unresolved request.

## Backend compatibility and decentralization

| Evidence checked | Implementation consequence |
|---|---|
| Settlement `DepositLog` and its pruning rules in `pallets/venue-settlement/src/lib.rs` | The log is a bounded recent record, not durable evidence that a missing deposit never happened. Search finalized blocks/events instead. |
| Settlement `deposit(origin, asset, amount)` and `Deposited { main, asset, amount, ingress_nonce }` | Bind the signed call and its event to the exact wallet, asset and u128 amount. Keep the nonce as exact decimal text. |
| Settlement `#[pallet::constant] VenueId` | Check the configured pallet instance at finalized state before signing and during recovery. Genesis alone does not identify the venue instance. |
| Installed Polkadot.js Header, Hash, Phase, MultiAddress, u128 and enum codecs | Tests use actual codec shapes for hashes, ancestry, signer, amounts and events; reuse the subscription receipt rules for recovered events. |
| Backend public health serializer reviewed in increment 17 | Its five public fields still cannot independently bind a credit report to a wallet, pallet or genesis. Keep the weaker node observation separate. |

The record and lock live only in the browser's current origin. The frontend
remains a static package that independent validators/operators can serve from
IPFS. There is no custody service, centralized recovery database, required
frontend server, signed-payload upload or new backend endpoint. Wallet signing
and configured chain/venue endpoints retain their existing roles.

History checks trust the configured RPC's chain data; this is not a light
client or independent finality proof. Archival state must be available at the
searched block for its events. A node that cannot provide that history leaves
the request unresolved. Configuring another suitable RPC for the same chain
and venue preserves this journal's identity on the same origin; an explicit
in-app archive-node chooser remains future work.

Web Locks coordinate cooperating tabs on one origin only. Another browser,
device, hostname, CID subdomain or gateway origin has separate storage and
locks. Clearing site data, private-mode expiry or browser eviction can also
remove the record. The UI explains origin isolation, and cross-origin public
request-file export/import remains follow-up work. Neither operator hosting
nor a content-addressed UI makes browser storage permanent.

## Self-review findings

- A recent deposit log looked like the simplest recovery source, but backend
  pruning makes absence inconclusive. Recovery uses exact finalized history
  and never treats a missing log or balance change as a resolution.
- Reading then writing localStorage cannot lock two tabs. The operation now
  acquires Web Locks before opening the wallet, and verifies actual persistence
  before broadcast. Unsupported coordination has an explicit failure state.
- Different spellings of the same runtime pallet initially made different
  journal keys. A failing regression drove normalization matching Polkadot.js's
  lower-camel runtime key. Alternate wallet encodings share a canonical key.
- A null history field was initially ignored. A failing corruption regression
  now requires every present cursor to validate, along with size, amount,
  decimals, transaction hash, wallet and outcome constraints.
- Restored known results can carry a previous wallet address presentation.
  Journal reads already establish wallet-byte equality; a rendered regression
  now confirms the actual node-progress hook works with the current address.
- A low-level crypto test in jsdom hit its separate Uint8Array realm. Actual
  SS58 normalization is tested in the Node journal suite; rendered coverage
  exercises the real progress hook after that validated storage boundary.
- A navigation test clicked a loading-state link while the saved card replaced
  it. The test now positively waits for the unresolved saved state it intends
  to exercise, then verifies that the withdrawal form really opens.
- A single 16-block page per click would make older recovery tedious. A failing
  regression drove up to sixteen saved pages per click, with a yield and Stop
  control between them. Search still has a bounded endpoint and Continue action.
- Copy tests rejected technical terms and dense sentences. User-facing text
  now uses transfer, records and simple steps; no copy checks were weakened.
- Maintained external learnings copies and the OFE checkout were absent. The
  entire tracked learnings file was compared across PR #17's merge with no
  changes. Notification, wallet-identity and funding-boundary guidance was read.

## Validation and remaining work

Validation passed:

- Full preflight: repository guards, TypeScript, 167 Vitest files / 2,478 tests,
  six Node IPFS package tests and the hosted production artifact check (17 files).
- Static IPFS build and independent package verification: 20 files. This
  fixture-configured artifact records the base commit plus uncommitted changes;
  it is not a configured clean release for publication.
- The funding-hook suite passed all 21 tests after adding one final wiring
  regression: refusing the record write prevents the prepared send from running.
  That makes 2,479 tests across the suite. Production code was unchanged after
  full preflight; TypeScript and documentation guards passed again.

Tests cover durable pre-send saving, reload, simultaneous tabs, storage
failure before/after sending, malformed records, exact finalized receipts,
pruned/stalled history, saved cursors, Stop/Continue, wallet changes, request
acknowledgement and rendered hosted/IPFS links. No test sends a real transaction.

Existing advisory output still reports the missing `@polkadot/ui-settings`
peer, absent OFE checkout, dependency bundler warnings and large chunks. These
did not fail preflight and were not changed in this increment.

Withdrawal requests retain increment 17's page-lifetime tracking. Their signed
nonce, backend acceptance and eventual payout need a separate durable protocol;
deposit history cannot prove any of those. Cross-origin request files, archive
node choice, independently verified trading credit, first-use setup, wallet
remainder and bridge handoff remain on the roadmap.

A crash between saving and broadcasting can leave an unresolved record for a
transaction that was never sent. Dropped or expired transactions can likewise
remain unresolved indefinitely: this increment does not prove non-inclusion
or expose an override that clears uncertainty. Recovery of those cases needs
additional expiry/nonce evidence and a reviewed release rule, not an instruction
to clear browser storage. Existing trading funds and withdrawal controls remain
available while new deposits in that scope are blocked.

Before release, qualify Web Locks and site-storage behavior with supported real
wallet browsers, two tabs, reload during signing/broadcast, pruned and archival
RPCs, narrow screens and isolated IPFS origins. Historical unknown transfers
from versions before this journal cannot be reconstructed from a record those
versions never saved. No funded transfer, deployment or IPFS publication is
performed by this increment's validation.
