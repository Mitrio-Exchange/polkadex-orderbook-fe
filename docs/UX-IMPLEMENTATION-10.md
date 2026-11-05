# Frontend increment 10: take a removal request to another browser

## Scope and user outcome

Branch: `feat/ux-portable-removal-recovery`, based on `9e1a358`, the merge of
PR #9 into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

An unresolved key-removal request previously stayed in one browser origin.
A user opening another IPFS release or another browser could not bring that
request's details along. This increment adds a small public JSON file and
an explicit import flow on **Trading accounts**. The destination saves an
unknown result and checks the chain again, without another wallet signature.

This is portability for key-removal status checks. It does not move private
keys, pending orders, setup requests or cross-origin locks. It does not prove
that a never-included transaction expired. Those remain distinct work.

## Structured instructions for the frontend team

1. Keep the normal account page compact. With no saved removal, put the file
   chooser inside **Saved request file**. With a saved removal, show **Save
   request file** beside the status area so users can take it with them.
2. Explain the purpose in simple words: "Use this file to check a removal in
   another browser or copy of this app." Explain that it contains public
   request details and is not a key backup. Do not ask for a password.
3. Allow download while the chain node is offline and when no trading key is
   held in this browser. Read the existing local request, copy only the
   allowed public fields, and ask the browser to download JSON. Report
   **File download started**; the app cannot prove the file reached disk.
4. On the destination, require the owning main wallet to be selected. A local
   trading key is unnecessary. Read the chosen file in the browser, without
   uploading it to a gateway, support service or analytics endpoint.
5. Reject files larger than 16 KiB before reading. Parse only version 1 of
   the exact schema below. Reject key backups, unknown fields, invalid account
   addresses and malformed heights or hashes. Compare wallet addresses by
   account bytes, so different SS58 displays do not cause false mismatches.
6. Check genesis, venue ID and pallet against this app's settings. The file
   cannot choose a node, network, service endpoint or runtime call. Keep
   chain heights as canonical decimal strings within u64.
7. Preview the full owning wallet, trading key and request hash. Merely
   choosing a file must not write storage, fetch a receipt, open the wallet
   or change the trading account selection. **Not now** closes the preview.
8. Explain: "Use only a file you saved for this request." Explain that an
   unknown result prevents another key removal. Offer **Use file and check**
   as the explicit confirmation. An unrelated or fabricated hash may remain
   unresolved, so never imply the preview proves the request exists.
9. On confirmation, validate the file and context again under the existing
   same-origin lock. Refuse to replace any record, including a known result
   that has not yet been acknowledged. A corrupt record also blocks import.
10. Save only a fresh pending record: no observed block, claimed result or
    imported search progress. Verify the storage write before checking the
    chain. A storage failure must show an error and must not start the search.
11. Run the existing bounded history check only after this explicit action.
    Reuse its progress, stop and continuation controls. Limit each action to
    16 pages of 16 block bodies, with the existing timeout per page. No fee
    query, signature, broadcast or automatic retry belongs in this path.
12. If the node check fails, keep the pending record and expose the normal
    status-check error. Offer a later check. A scan with no receipt, an old
    request or a pruned node never means failure or safe-to-resend.
13. Before accepting a receipt, bind the matching signed transaction to the
    owning wallet, target key, configured pallet and `removeProxy` call.
    Require exactly one target argument. Only then read the indexed finalized
    success/failure event. An unrelated successful transaction with the same
    supplied hash cannot complete this request.
14. Keep the existing finalized access checks. Report removal only when the
    exact call succeeded and both current finalized access records agree
    that the key is absent. If it is linked again, show that state. Retain
    the engine-lag notice and do not claim pending trades were cancelled.
15. Ignore late file reads after wallet changes, unmounts or a newer file
    selection. Stop chain searches on navigation. No old result may reset a
    newly selected wallet's trading key. Keep encrypted key backups intact.

## File contract

| Field | Requirement |
|---|---|
| `format` | Literal `venue-removal-recovery` |
| `version` | Integer `1` |
| `genesisHash` | 32-byte hex hash matching this app's chain |
| `venueId` | Integer from 0 through u32 max, matching this app |
| `pallet` | Exact configured pallet name; bounded identifier |
| `main` | Owning account address, normalized to SS58 |
| `proxy` | Trading key address, normalized to SS58 |
| `hash` | 32-byte signed transaction hash, normalized to lowercase |
| `beforeBlock` | Original preflight height as a canonical u64 decimal string |
| `createdAt` | Nonnegative safe integer timestamp; never expiry evidence |

No extra fields are accepted. Export builds this list explicitly even if
the source object contains other fields. In particular, never include key
material, encrypted key bytes, passwords, signed transaction bytes,
signatures, RPC credentials, a status, an observed block or a history cursor.
The destination cannot trust another origin's reported search coverage.

The public journal remains version 1 and backward compatible. Existing
same-origin records and search cursors still load. Imported files begin at
the normal search start; repeated import cannot overwrite a pending request.
The browser file cap and the decoded text's UTF-8 cap are both enforced.

## Backend compatibility and decentralized operation

| Verified backend source | Requirement retained |
|---|---|
| `runtime/src/lib.rs`, `BlockNumber`, `Header`, `Address` | u64 heights and signed account identity; no JS floating-point height conversion |
| `pallets/venue-settlement/src/lib.rs`, `remove_proxy` | Owning signed origin, exactly one proxy argument, call index 2 |
| `Accounts` and `ProxyOwner` storage | Current finalized access observations must agree |
| `engine/venue-core/src/state/v2.rs`, `ProxyRemoved` | Chain ingress updates engine access and clears scope/usage; it does not cancel waiting orders |
| `docs/engine/deployment.md`, archive-node guidance | Retained block bodies and historical event state are needed for old receipts |

No backend schema, gateway API or pallet change is required. The file does
not carry an endpoint. Each static frontend uses its own configured chain
RPC and verifies genesis before reading. Independent validators can host
the frontend and provide historical reads without a central receipt service,
cloud account, sponsor or private-key transfer.

The installed Polkadot API marks `chain.getBlock(hash)` as historical and
swaps its metadata registry for that block. The decoded call supplies the
signer, pallet, method and arguments used by receipt identity checks. Events
are read at the same historical hash through `api.at(hash)`.

These are consistency checks against the configured node, not independent
consensus or trie-proof verification. The destination operator still chooses
that node. This increment adds no node picker or silent provider failover.

Files do not synchronize origins. Keep the original app available and do
not treat an empty destination journal as proof that earlier activity failed.
Use an isolated IPFS origin for wallet access. Existing shared-path-gateway
blocks, relative assets, hash routes and static-only build rules remain.

## Review the code in this order

1. `src/lib/account/removalRecoveryFile.ts`: size limits, strict schema,
   address normalization, context checks and public-field-only serialization.
2. `src/lib/account/deviceRemoval.ts`: export from an existing request;
   locked, verified pending restore with no overwrite or network side effect.
3. `src/core/utils/orderbookService/venue/removalReceipt.ts` and
   `deviceAccess.ts`: bind the exact transaction to service-selected identity
   before trusting its events.
4. `src/lib/account/removalRecoveryIO.ts`: bounded local file read and JSON
   download. Download acceptance is the only success this helper claims.
5. `src/core/hooks/useDeviceRemovalRecovery.ts`: explicit restore followed
   by existing bounded checks, cancellation and wallet-scoped updates.
6. `src/components/account/RemovalRecoveryFile.tsx` and
   `src/pages/TradingAccounts.tsx`: preview, confirmation, errors, offline
   download and late-read isolation. Shared copy is in `src/copy/deviceRemoval.ts`.

## Self-review findings and fixes

- A hash match alone was enough before portable input existed. Tests that
  changed wallet, key, pallet, method or signed status first demonstrated the
  old acceptance. The reader now rejects all five before reading events.
- Importing a completed record could falsely transfer trust from another
  origin. The file excludes status and progress, extra claims are rejected,
  and controller/service tests restore a confirmed source as pending.
- A slow file read could replace a newer preview or survive a wallet switch.
  A generation guard now ignores those late replies; rendered tests exercise
  both orderings. Persisting a request also clears any stale preview.
- The UI must distinguish a file-storage problem from a failed node check
  after successful import. Persisted requests stay in the normal status area
  with its retry/stop controls; storage failures keep the preview and error.
- "Recovery" failed the repository's syllable rule. The user-facing label is
  **Saved request file**; tests check the shared copy's existing reading rules.

## Validation and release instructions

The new receipt-identity tests were observed failing on the previous behavior.
File codec, controller and UI tests were run before the corresponding code
was introduced. The final suites cover real File/Blob/FileReader behavior,
real Polkadot account/header/phase codecs and a SCALE-decoded signed transfer
from the installed Substrate fixture. That transfer is deliberately unrelated
to removal; it verifies rejection at the actual extrinsic boundary.

Service tests export a confirmed source, simulate fresh origin storage,
restore pending and recheck through the normal chain adapter. They verify
one original signature and broadcast, no new fee query and no gateway fetch.
They also alter a file's key while retaining a real matching request hash and
require the saved result to remain pending. Rendered tests cover malformed,
wrong-context and oversized files, late reads, storage/download/read failures,
stop during imported checks and download when account RPC reads are offline.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 143 files, 2,046 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed; 17 shipped files checked |
| IPFS production build and verification | Passed; 20 package files checked |
| `git diff --check` | Passed |

The IPFS build used fixture endpoints and recorded uncommitted source changes
in its manifest. No dependency or lockfile change was needed. Existing
dependency and bundle-size warnings remain. No live wallet transaction,
visual-browser qualification, IPFS publication or deployment is claimed.

Before production release, test two isolated IPFS origins in supported desktop
and mobile wallet browsers. Use the same chain/venue/pallet with independent
archive nodes. Exercise unknown, old successful, finalized-failed and
currently-relinked requests, pruned history, a runtime-upgrade boundary,
storage denial, Stop, reload and wallet changes. Verify the downloaded file's
fields and that importing never opens a signing prompt. This requires a
separate authorized test environment; local tests are not live-wallet proof.

## Remaining UX work

1. Add explicit, verified node choice and useful history-retention feedback.
   Do not let a file silently redirect the user's network connection.
2. Establish transaction lifetime and nonce evidence before offering a path
   for dropped or never-included requests. Do not add a force-clear action.
3. Design separate portable status records for other operations only after
   their chain identity and no-replay contracts are established.
4. Continue scope editing/renewal and authoritative per-key usage work.
5. Test comprehension with beginners. Ask them to distinguish a public request
   file from a key backup and explain what "result unknown" allows. Readability
   checks and successful builds do not establish centralized-exchange parity.
