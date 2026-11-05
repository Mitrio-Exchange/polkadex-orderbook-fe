# Frontend increment 7: recoverable key removal and local backups

## Scope

Branch: `feat/ux-device-removal`, based on `01ef350`, the merge of PR #6 into
`venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

This increment replaces the old remove-and-delete flow with a durable request
and an explicit status check. It also fixes local export errors and separates
file encryption from the password used to unlock the live trading key.

## Review in this order

1. `src/lib/account/deviceRemoval.ts`: durable public record, strict decoding,
   owner/chain/venue identity, same-origin locking, no automatic resubmission.
2. `src/core/utils/orderbookService/venue/deviceAccess.ts`, `removalReceipt.ts`
   and `removalSubmission.ts` in that same directory: finalized storage,
   exact transaction receipts, event-phase matching and bounded subscriptions.
3. `src/core/utils/orderbookService/venue/service.ts`: the complete wallet,
   journal, submission and verification wiring, without gateway authentication.
4. `src/core/hooks/useRemoveProxyAcccount.ts` and
   `src/core/hooks/useDeviceRemovalRecovery.ts`: submission, recovery, cache
   invalidation and protection against a late result for a different wallet.
5. `src/components/account/DeviceRemovalStatus.tsx`,
   `src/pages/TradingAccounts.tsx` and `src/copy/deviceRemoval.ts`: review,
   pending/failed/confirmed states, backup form and plain-language copy.
6. `src/lib/account/downloadBackup.ts` and the wallet provider: encrypted
   export of a copy, error propagation and preservation of the original key.

## User-facing instructions

1. Open Wallet > Trading accounts and find the key you want to stop using.
2. Cancel any waiting trades first. Removing access does not cancel them.
3. Choose **Remove from the exchange**. Show the owning wallet and full key
   address in the review, and state that a network fee applies.
4. Explain that the key and its backups will stay where they are. Require
   **REMOVE**, then ask that wallet to sign. Disable repeated submissions while
   the request is being prepared or a saved result still needs attention.
5. Keep the result on the page instead of relying on a success toast:

   | State | Required behavior |
   |---|---|
   | Pending or uncertain | Show **Check removal status**; no resend or dismiss action |
   | Node or storage read failed | Explain the failed read and offer retry; do not invent success |
   | Finalized request failed | Explain that the chain refused it; retain keys and backups |
   | Exact finalized success and access absent | Name the observed chain height; explain engine catch-up |
   | Exact finalized success but key linked now | Explain that the request ended but current access exists |
   | Known result acknowledged | Clear only the public recovery record |

6. After a reload on the same origin, restore the saved status without sending
   anything. Status checks need neither the trading key nor another signature.
7. After confirmed removal, retain the connected wallet so the user can inspect
   the result. Clear the affected trading selection only when it still belongs
   to the same wallet. Keep local deletion as a separate choice.
8. To back up a local key, ask for its unlock password if needed and a separate
   password for the file. Require at least 12 characters, reject digits-only
   passwords including spaced digits, and require the repeated entry to match.
9. Explain that whoever holds both the file and password can use the key's
   trade access. Ask the user to store the password apart from the file.
10. Report errors in the backup form. Say **Backup download started** only
    after file generation and the browser download call return. The app cannot
    confirm that a person saved the file to disk.

## Backend and library compatibility

| Source | Implementation requirement |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `remove_proxy` | The owning wallet signs; Accounts and ProxyOwner must both cease linking the key |
| `engine/venue-core/src/state/v2.rs`, `ProxyRemoved` | Engine state follows chain ingress; do not claim immediate catch-up or cancellation of waiting orders |
| Substrate finalized block bodies | Match the saved signed-extrinsic hash exactly; a different removal is not this request's receipt |
| `system.events` and `Phase::ApplyExtrinsic` | Match the event index to that transaction; another transaction's success proves nothing |
| Polkadot `signAsync` / `send` | Sign first, persist the public hash, then broadcast once; timeout/disconnect is uncertain |
| Polkadot keyring `pair.toJson` | It re-encodes the pair in place and an empty password does not encrypt; export a cloned substrate pair with a separate password |

All access checks verify the configured genesis and read both storage entries
at one finalized head. The receipt scan walks that head's parent chain, stops
at the preflight height, and checks at most 32 blocks. Event storage is decoded
using the API at the receipt's block, so historical runtime metadata is used.
No REST gateway receipt service or backend change is required.

An observed absent key alone cannot resolve the request: another transaction
may have removed it while this signed request remains pending. Confirmation
therefore requires both exact finalized success and current absence. A
finalized dispatch failure is separately known, while network failure is not.

The submission observer closes after 45 seconds and unsubscribes, including
when the subscription handle arrives late. Public chain reads are bounded to
15 seconds. A timeout bounds the UI wait; it does not cancel a transaction
already delivered. There is no second broadcast from recovery.

## Decentralization and IPFS constraints

1. Run the flow in the static client using the configured RPC node and the
   owner's wallet. Require no application server, sponsor or cloud login.
2. Store only public recovery fields on this browser origin. Never persist the
   signed transaction, signature, private key, mnemonic or password in that
   record. Keep existing private keys in their existing local key store.
3. Use Web Locks and storage events for coordination on the same origin.
   Different browsers or IPFS origins do not share a lock or recovery record.
   They must not be presented as coordinated devices.
4. Preserve keys and backups when access is removed. Neither local deletion
   nor a cloud-backup deletion is part of the chain operation anymore.
5. Preserve the static build, relative assets, hash routes and origin-isolation
   guard from increment 5. Export stays local and works without the gateway.
6. Describe RPC responses as observations from the selected node. Genesis,
   ancestry and record-consistency checks are not independent verification of
   an untrusted node's consensus or storage proof.

## Self-review findings and fixes

- A first draft treated finalized absence as sufficient. A failing test now
  proves that another transaction's removal leaves this request pending until
  its exact finalized receipt is found.
- A transaction can finish and the key can subsequently be linked again. This
  has a separate result; the page never labels current linked access as removed.
- Subscription cleanup can throw after a real receipt. The receipt is now
  resolved first, and a closed socket cannot erase it. A regression test covers
  both a late cleanup handle and a throwing cleanup function.
- A late wallet result previously could display success for the newly selected
  wallet. Both write and recovery hooks now scope callbacks and trading-key
  resets to the original wallet identity, with rendered hook tests.
- The inherited chain-removal hook deleted local and cloud copies. Those
  deletions are removed. A test verifies that confirmed removal retains the
  local key and connected main wallet.
- Export previously swallowed failures and displayed a completed-download
  toast. Errors now propagate, the form remains open, and the toast describes
  only the browser download request.
- Library inspection showed that empty file passwords are unencrypted and
  `toJson` changes the pair's encoded password. Real keyring round-trip tests
  now verify a distinct file password, encryption, original-password validity,
  and unchanged lock state after both successful export and download failure.

## Validation

Changed behavior was checked against failing tests before the fixes. The
suite includes real Polkadot Option, Header and Phase fixtures, real encrypted
keyring exports and a service integration test spanning signing, persistence,
broadcast, receipt lookup and finalized access checks.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 138 files, 1,876 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed; 17 shipped files checked |
| IPFS production build and verification | Passed; 20 package files checked |
| `git diff --check` | Passed |

The IPFS build used fixture endpoints and recorded the working-tree changes
in its package manifest. No new package dependency or lockfile change was needed.

No successful visual-browser qualification, live wallet transaction, IPFS pin
or network deployment is claimed. Existing dependency and bundle-size warnings
remain. The browser-launch limitation recorded in increment 5 still applies.

## Limits and next implementation instructions

1. Extend exact receipt lookup beyond 32 recent finalized blocks. A pruned or
   older receipt remains pending here; absence is never proof of rejection.
   A dropped request may also remain unresolved. Keep the record intact and
   add a validated historical receipt or transaction-expiry path before
   offering a new submission. Do not offer a force-clear button as recovery.
2. Add a reviewed removal-fee estimate from the actual call and runtime before
   opening the wallet. Do not hardcode a fee or native token.
3. Add scope edit/renewal through `set_proxy_scope`, retaining the same
   exact-result and public pending-operation requirements.
4. Add authoritative per-key usage, captured window and observed chain height
   to the backend read contract before showing remaining trade allowance.
5. Qualify real wallets and browser downloads on an isolated IPFS origin with
   a validator-run RPC. Include a disconnect after broadcast, a reload, a
   switched wallet, an expired key and a separate local deletion.
