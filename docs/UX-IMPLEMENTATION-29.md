# UX implementation 29: recover a rejected device setup

Status: implemented locally on `1de0f3c`, the merge of PR #28 into
`feat/ux-simple-price-history`. This branch is `feat/ux-setup-failure-recovery`.
It addresses the setup recovery finding submitted on PR #2. Backend reviewed
at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

A failed device setup must explain what happened and offer a useful next step.
A lost response must not cause another transaction. The user keeps their wallet,
local trading key, chosen permissions, and control over every new attempt.

1. Connect your wallet and choose **Set up or check this device**.
2. Choose your limits, select who pays, and choose **Review device access**.
3. Read the limits and costs. Choose **Confirm in my wallet** only when ready.
4. If the chain says there are too many device keys, remove a key you no longer
   use from your linked devices. If setup funds cannot be held, add funds to
   your wallet. Other finalized refusals explain that the chain rejected setup.
5. After a confirmed refusal, the form shows the pair, amounts and payment choice
   you reviewed. Fix the cause and choose **Review device access** again. Read
   the new fee estimate before choosing **Confirm in my wallet** again.
6. Earlier network fees may still have been charged. A failed setup does not
   promise a refund.
7. If the result is unknown, choose **Check setup status**. This checks chain
   records without opening a wallet approval or sending the request again.
8. If you close the app, return to the same site in the same browser. Open setup
   and choose **Check setup status**. New direct attempts retain their public
   transaction details so a finalized refusal can be found after reopening.
9. An older request can take more than one status check. Each check reads a small
   page and remembers its position. An empty search does not prove failure.
10. If another tab is handling setup, finish or close that tab first. Setup needs
    browser storage and Web Locks to save progress and coordinate tabs.

The recovery form requires a fresh review and a new wallet approval. Neither a
status check nor a successful first step signs the next transaction automatically.

## 2. Required state behavior

| Evidence | Screen behavior | Next allowed action |
|---|---|---|
| Finalized `TooManyProxies` | Explain the key limit; keep reviewed inputs | Remove an unused key, review again |
| Finalized `DepositNotAvailable` | Explain that setup funds could not be held | Add wallet funds, review again |
| Another finalized dispatch failure | Say the chain rejected setup | Review again; do not invent a reason |
| In-block refusal without finalization | Keep waiting for finalization | No retry based on an unfinalized error |
| Transport failure or watch timeout | Show the uncertain state | Read status only |
| Matching finalized registration with exact scope | Finish setup and select its local key | Existing success/backup flow |
| Matching failed receipt after reopening | Show the named reason and restore the form | Fresh review and wallet approval |
| First `register` transaction succeeded; second step was never sent | Explain that only the first step finished | Fresh review before adding the key |
| New direct record saved before signing, with no transaction hash | Explain that nothing was sent | Fresh review; no silent submission |
| Old record without a hash, or sponsored request without a receipt | Keep the result unknown unless registration is confirmed | Status check only |
| Missing, pruned, inconsistent or wrong-chain/venue history | Keep saved identity and block resubmission | Check after restoring the right connection |
| Installed owner/scope mismatch | Keep the mismatch warning | Inspect linked devices; no automatic permission change |

## 3. Implementation instructions

1. `pendingDevice.ts` stores version 2 for new attempts. Save only public proxy,
   scope, mode, transaction hash, SCALE call bytes, step and search cursor. Do
   not store a mnemonic, private key, signature or signed extrinsic here.
2. Acquire a Web Lock for the network, venue and funding account before examining
   or replacing an outstanding attempt. Reject a competing tab instead of
   queuing an approval that may become stale. Recheck the saved proxy after
   acquiring the lock.
3. Save and read back the signed transaction identity before calling `send`.
   If this fails, do not broadcast. Each step replaces the previous transaction
   only after the next signed identity has been saved.
4. `sendSetupTransaction` waits for finalization, ignoring provisional in-block
   errors. Bound the watch to 45 seconds, unsubscribe on completion/timeout,
   handle a late subscription handle, and never interpret timeout as failure.
5. `readSetupReceipt` walks at most 16 finalized blocks per check. Validate saved
   anchors/cursors, returned block headers, transaction hash, signer and exact
   call bytes. Match one system outcome at the exact extrinsic index. Decode
   the refusal using that historical block's runtime registry.
6. Name a refusal as a key or setup-funds problem only when its pallet and error
   name match the configured settlement pallet. A different/future error still
   permits review after finalized failure, with a generic rejection message.
7. Setup reads check chain genesis and venue identity. Bound recovery reads to
   15 seconds and stop further history requests when that check ends. Keep
   missing/pruned/unreadable history unresolved, with no resend.
8. Do not advance the saved cursor past a terminal receipt. Before a new explicit
   attempt replaces it, recheck its outcome from the configured node. Only
   confirmed failure or a confirmed completed first registration step permits
   that replacement. A new version 2 direct record with no hash is separately
   known unsent under the same tab lock; legacy/sponsor records do not qualify.
9. Once a sponsor has accepted a request, a later failed confirmation read stays
   uncertain even when the read error has a familiar configuration name.
10. `DeviceSetup` handles the explicit retry outcome by returning to editable
    inputs. Restore amounts as ungrouped decimal text, not display strings with
    commas. Keep the reason and fee warning visible. Do not carry `checkOnly`
    or the old resume key into a newly reviewed candidate.
11. Refresh setup facts before a new direct fee estimate. Keep status checks
    independent of key creation, wallet signatures and success notifications.

## 4. Backend and decentralization boundaries

The existing settlement calls remain `register`, `addProxy(proxy, scope)` and,
where available, atomic `utility.batchAll`. Runtime scope encoding is unchanged.
The backend's `do_add_proxy` can reject `TooManyProxies`; registration and key
creation can reject `DepositNotAvailable`. These are distinct from gateway
sponsor refusals. Receipt lookup uses ordinary finalized chain RPC and system
extrinsic events; no new backend endpoint is required.

Recovery runs in the browser and reads the configured chain node. It introduces
no central account service, hosted recovery database, signing service or custodian.
Validators can still serve the static IPFS package and use their own configured
nodes. Public recovery data and keys remain scoped to the browser's origin.
Switching IPFS gateways/origins does not silently move or share them.

A configured RPC node's finalized report is the trust boundary. This is not a
light-client proof or a claim that every public node is trustworthy. Node
identity checks prevent accidental chain/venue mismatch; they do not make a
malicious RPC trustworthy.

## 5. Validation and self-review

The original rendered reproduction was made into a regression test and failed
before implementation: finalized `TooManyProxies` still displayed an unknown
result and offered status checks only. The repaired integration uses the real
registration hook, registration service, local store, receipt search and setup
component, with wallet/RPC boundaries controlled by the test.

Coverage includes named and unknown finalized refusals; reopening and explicit
retry; lost responses; no duplicate signing; first-step-only recovery; old versus
new records; sponsored uncertainty; storage failure before send; tab contention;
exact decimal inputs; venue identity; receipt pagination; mismatched signer/call;
missing or conflicting events; pruned history; provisional failures and reorgs;
watch timeouts and subscription cleanup. Boundary tests include SCALE-decoded
headers, phases, dispatch errors, and an unrelated signed transfer.

Self-review corrections made in this sprint:

- Preserved uncertainty when a sponsor accepted but its later confirmation read
  failed. A familiar error name was insufficient evidence of refusal.
- Kept terminal receipts reachable for the next check instead of saving a cursor
  that had already passed them.
- Preserved the proof difference between legacy hashless records and newly
  captured direct attempts that were never sent.
- Restored input amounts with exact ungrouped decimals so `1,000` does not become
  invalid input after returning from a refusal.
- Kept a rechecked setup tied to the same proxy across lock acquisition.
- Kept typed limits on screen when refreshing direct setup costs fails.

Final validation on Node 22:

- Full preflight passed: 3,066 Vitest tests across 193 files, TypeScript, all
  repository guards, six IPFS package tests, and the production build.
- The production artifact check inspected 17 shipped files.
- The static IPFS build and verification passed with 20 verified files.
- The IPFS package was built from the tested working tree and correctly marked
  as containing uncommitted changes. It was not pinned or published.
- No live wallet transactions were sent.

## 6. Remaining work and manual qualification

- Old failed setups whose original version never saved a hash cannot gain one
  retrospectively. They stay check-only; a verified manual receipt import is
  future work. Do not instruct users to clear site data to bypass this guard.
- Sponsored attempts retain the existing registration-only recovery path. This
  sprint does not add sponsor transaction receipt persistence.
- Setup-specific alternate archive-node selection and portable public recovery
  files are future work. A pruned configured node may leave the check unresolved.
- Same-origin Web Locks cannot coordinate separate browsers or IPFS origins.
  Validators should serve the app in a secure browser context; environments
  without Web Locks receive an explanation before signing.
- Live wallet/runtime testing, mobile and screen-reader checks, and independent
  IPFS hosting qualification still need completion. Run a full-key-slot refusal,
  insufficient setup funds, connection loss, reload, and two-tab scenario on a
  funded test wallet before release. Also test a runtime with separate register
  and add-key transactions.
