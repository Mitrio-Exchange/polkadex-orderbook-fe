# UX implementation 19: carry a deposit reference between sites

Status: implemented locally for review. Base: merged PR #18,
`abd78331b8544bc9cca13f2ad911befd2c746c55` on `venue/api-scope-reasons`.
Backend reviewed: `mitra-venue` at
`738a2c50efc49c2319563958bbf38217831754b8`. No backend change required.

## 1. Goal and scope

Let a person continue checking a wallet-to-trading transfer after moving to
another browser or an independently hosted IPFS frontend. The starting point
is increment 18's saved public reference and bounded finalized-history search.

Instructions for the user:

1. On the old site, open the saved transfer.
2. Choose **Save transfer file** and check that it reached your device.
3. Open the new site and choose the same wallet.
4. In Transfer, open **Take this transfer to a new site**.
5. Choose your file and review the wallet, reference and amount.
6. Choose **Use this file**, then **Check this transfer**.
7. If needed, choose **Keep searching**. A missing match does not prove failure.

This increment does not add a transfer, a fee, a wallet prompt or a central
recovery service. It covers deposit references only. Withdrawal request and
claim tracking remain separate work.

## 2. Screen instructions

### Export a reference

1. Offer export for both unresolved and resolved saved deposits, before the
   user acknowledges the result.
2. Explain that the file includes the public wallet, coin and amount, and no
   keys that can move funds. It is not a private account backup.
3. Start a JSON download only on a click. Show "Download asked for" and ask
   the user to check their device. Never claim durable file delivery.
4. Keep the saved transfer intact if download fails or succeeds.
5. Use the existing browser download helper; add no upload endpoint.

### Preview before import

1. Put the optional file flow at the top of the empty wallet-to-trading form.
2. Read only the file the user chooses. Enforce a 16 KiB limit before reading
   and again in the parser, including the actual UTF-8 size.
3. Validate the entire file and its wallet/network context before preview.
4. Display the wallet, reference and exact formatted amount. State that the
   coin name and shown amount come from the file. Show asset ID and raw atomic
   units under details for technical inspection.
5. Explain that the file is not evidence of success, and importing it pauses
   new deposits until its result is found and acknowledged.
6. Pause the deposit button while a file is read or reviewed. Let the user
   close the preview or select another file before import. Withdrawal remains
   reachable through the direction control or the saved-transfer link.
7. Show read, validation and storage failures as errors. Reset the file input
   so choosing the same file again works.

### Import, then check

1. Require an explicit **Use this file** click. File selection alone must
   neither persist a record nor search the chain.
2. Take the same wallet/chain/venue/pallet Web Lock used by deposit submission.
   Reject any existing record, including resolved or unreadable records.
3. Revalidate the file at the write boundary. Persist only public identity and
   an `unknown` outcome, with no imported cursor. Verify storage readback.
4. Cancel a waiting import on wallet/page change. Ignore late file-reader
   completions, old callbacks and duplicate import clicks.
5. Restore the existing saved-transfer panel. A separate **Check this transfer**
   click starts the established bounded history search. Do not scan on import.
6. Keep the file-origin label after reload and after receipt recovery. A chain
   receipt checks the asset ID and atomic amount, not the file's ticker or
   decimal metadata.
7. Permit acknowledgement only after observing a finalized success or failure.
   Do not offer a reset or resend based on missing history.

## 3. Portable format and trust boundaries

The format is `venue-deposit-recovery`, version `1`. Unknown or missing fields
are rejected. Export selects fields explicitly instead of serializing a local
journal or the configuration object.

| Fields | Meaning and validation |
|---|---|
| `format`, `version` | Exact format and supported schema version |
| `genesisHash`, `venueId`, `pallet` | 32-byte chain hash, u32 venue, runtime pallet name |
| `main` | Valid 32-byte wallet address; compare account bytes across SS58 spellings |
| `hash` | 32-byte hash of the original signed transaction, not its signed bytes |
| `beforeBlock`, `beforeHash` | Canonical u64 decimal height and 32-byte finalized anchor hash |
| `assetId`, `units` | `native` or `local:u128`; positive canonical decimal u128 amount |
| `decimals`, `ticker` | Bounded display hints; 0 to 38 decimals and a nonempty bounded ticker |
| `createdAt` | Nonnegative safe integer timestamp; not used as chain evidence |

Normalize hash casing and the pallet's first character consistently with
runtime access and the existing journal key. Do not lowercase the whole pallet
name. The same runtime pallet must not become two independent send locks.

Exclude results, history cursors, RPC/gateway URLs, signatures, signed
extrinsics, private keys, wallet extension objects and arbitrary properties.
An exported known result becomes unknown when imported. The receiving app must
find the result again using its own configured chain connection.

The imported journal carries `imported: true`, preserved by subsequent checks
and reloads. This is a display-source label, not a trust upgrade. The portable
file has no ability to select a node or execute a request.

## 4. Backend compatibility

The reviewed backend remains the source of protocol truth:

| Backend behavior | Frontend requirement |
|---|---|
| `pallets/venue-settlement/src/lib.rs`: `deposit(origin, asset, amount)` uses the signed caller and u128 units | Match exact wallet, pallet, method, asset and units in the finalized transaction |
| `Deposited { main, asset, amount, ingress_nonce }` accompanies the matching extrinsic | Require the correct event phase and exact receipt; preserve nonce as a decimal string |
| `VenueId` identifies the settlement instance | Check the configured runtime constant on chain before trusting history |
| `DepositLog` is pruned after covered settlement is no longer revocable | An empty recent log is not evidence of failure; retain finalized-history recovery |
| Public health has role, ingress progress, lag, order-entry state and fatal state | Treat trading-credit progress as an attributed node report, never a portable proof |

`src/core/utils/orderbookService/venue/depositRecovery.ts` continues to check the
chain genesis, runtime venue, canonical anchor, transaction hash/call and
receipt events. Its 16-block pages and 10-second page deadline are unchanged.
The hook runs at most 16 pages per explicit check and allows Stop/Continue.

Tests exercise the real service factory with real Polkadot SCALE codec field
shapes. They export a reference with a known result, use a fresh origin store
and another SS58 address spelling, import as unknown, and find the receipt
again without a second submission.

## 5. Decentralization and IPFS requirements

1. Keep the frontend statically buildable and preserve hash routes on IPFS.
2. Let independent hosts carry the same public file schema without a shared
   database, hosted session, privileged API or central recovery coordinator.
3. Keep node configuration in the existing config layer. A file must never
   inject an endpoint, fetch a URL or redirect the browser.
4. Keep signing in the user's wallet. This flow carries no signing capability
   and does not move funds.
5. State the isolation boundary: each origin/browser has separate storage and
   locks. Import does not sync other sites or prevent sends elsewhere.
6. Retain the configured RPC trust assumption. These checks do not provide a
   light client or independently verified finality. A healthy public endpoint
   does not prove that a wallet's balance has been credited.

An IPFS frontend still needs reachable chain and trading nodes. Portable files
reduce dependence on one frontend origin; they do not make live trading work
offline or replace validators and archive services.

## 6. Implementation map

| File | Responsibility |
|---|---|
| `src/lib/wallet/depositIdentity.ts` | Shared local/file identity validation and pallet naming |
| `src/lib/wallet/depositRecoveryFile.ts` | Strict bounded public schema, context checks and explicit export |
| `src/lib/wallet/depositRecoveryIO.ts` | Browser File reading and JSON download |
| `src/lib/wallet/depositRecovery.ts` | Export, preview, locked import and preserved import-source label |
| `src/core/hooks/useDepositRecovery.ts` | Action lifecycle, cancellation, cache refresh and stale-callback guards |
| `src/components/wallet/DepositRecoveryFile.tsx` | Preview/import/download controls and source labels |
| `src/components/wallet/DepositRecovery.tsx` | Export on saved results and persistent display-source disclosure |
| `src/pages/Transfer.tsx` | Empty-form import entry and deposit guard during review |
| `src/copy/depositRecovery.ts` | Plain-language messages under existing copy checks |

## 7. Validation and review

Validation passed with Node 22 and the repository example test configuration:

- Full `scripts/preflight.sh`: all guards, TypeScript, 170 Vitest files with
  2,544 passing tests, six Node IPFS package tests, and the hosted production
  artifact check covering 17 shipped files.
- Static IPFS build and separate package verification: 20 files. This used
  fixture configuration and records the merged base plus uncommitted changes;
  it is a validation artifact, not a publication-ready operator release.
- Whitespace and documentation-path checks passed. Tests include actual
  browser `File`/`FileReader` and download `Blob` shapes, the real service
  factory, cross-origin store reconstruction, SCALE chain field shapes,
  rendered import actions, cancellation, containment and no-resend guards.

Existing non-blocking advisories remain: missing `@polkadot/ui-settings` peer,
missing OFE checkout, dependency annotation/eval warnings and large chunks.
No funded transaction or manual device/browser qualification was performed.

The test-first run failed for missing file/controller methods; the hook and
rendered flow tests also failed before their implementation. The plain-copy
check caught hard-to-read labels and "venue" jargon, which were simplified.
Type checking caught a mismatched reference-label key, which was fixed.

Self-review findings:

1. File display metadata was the fastest trust assumption. A valid u128 amount
   does not authenticate its ticker or decimal display. Preserve attribution
   after recovery and expose exact asset/units; do not imply metadata proof.
2. An existing completed record still needs acknowledgement. Import must not
   overwrite it merely because it no longer blocks chain settlement.
3. A successful storage write followed by failed readback can leave a record.
   Refresh storage after any import attempt and allow it to block new sends;
   never clear it as part of failure handling.
4. File completion can race a wallet change or another tab's save. Use
   generation guards in the view, abort signals in the hook/controller and
   the shared Web Lock at persistence.
5. A download call cannot prove that a file reached the device. Keep the
   journal and report only that the browser was asked to download it.
6. Collapsing a file preview can hide why the transfer button is disabled.
   Keep a visible reason beside the button while file review pauses new sends.
7. The transfer form previously lacked a render error boundary. Add one that
   leaves the surrounding page intact, offers retry and resets on wallet or
   route change. An injected invalid display value proves this containment.

Both maintained UX learnings copies were unavailable at the documented paths.
The whole tracked learnings file was compared against the merged base with no
changes; relevant receipt/state and account-identity rules were reread. The
upstream check reported the missing OFE checkout. Backend working changes were
left intact.

## 8. Remaining work and release qualification

1. Add explicit archive-node choice for deposit recovery, with genesis and
   venue validation and no replay, using the established removal flow as a
   design reference. A pruned configured RPC can leave recovery unresolved.
2. Define evidence for a transaction that was never included, expired or was
   signed but never broadcast. Do not infer failure from search absence or
   offer a local-data reset as the remedy.
3. Authenticate asset display metadata independently if the UI needs to remove
   the imported-file attribution. Do not silently trust a file's coin name.
4. Add durable withdrawal requests and claim tracking separately.
5. Qualify real browser/mobile download and file-picker behavior, wallet
   changes and Web Locks on supported secure origins. Exercise two independent
   IPFS hosts and an archive RPC with deliberately interrupted connections.
6. Test keyboard/screen-reader operation and long amounts/addresses on narrow
   screens. Automated rendered tests are not a substitute for this device pass.
7. Build publication artifacts from a clean reviewed commit and operator-owned
   configuration. Local fixture builds are not approved deployment bundles.

No live funds were moved, no IPFS content was published and no PR was opened
as part of starting this iteration.
