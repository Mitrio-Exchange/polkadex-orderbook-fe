# Frontend increment 8: review removal fees before the wallet

## Scope

Branch: `feat/ux-removal-fee-review`, based on `616a3e4`, the merge of PR #7
into `venue/api-scope-reasons`. Backend reviewed at
`738a2c50efc49c2319563958bbf38217831754b8`.

A user removing a trading key can now see the estimated chain fee before
opening their wallet. Previously the review only told them that their wallet
would show the fee. This implements item 2 of increment 7's remaining work.

The estimate comes from the actual removal call and its owning wallet. It is
checked again before signing. A missing, failed, expired or changed review
cannot open a wallet or send a transaction. Existing pending requests retain
their status-only recovery path, without needing a new fee estimate.

## Structured UX instructions

1. Open Wallet > Trading accounts. Choose **Remove from the exchange** for
   the linked key. Keep local deletion separate.
2. Show the full owning-wallet and trading-key addresses. Remind the user
   to cancel waiting trades first. Explain that key files and backups stay.
3. Show **Checking the network fee...** while the node answers. Disable
   removal during the lookup, even if the user has already typed **REMOVE**.
   Do not request a wallet signature to obtain this estimate.
4. Once the estimate is known, show **Network fee estimate**, the exact
   amount and the native coin symbol. Do not round a small fee to zero, use
   scientific notation or convert the integer amount through a JS number.
5. Say: **This wallet pays the fee. The final cost may change. Check your
   wallet before you continue.** Do not call this a maximum charge or claim
   that the wallet has enough funds.
6. Explain that held key funds return to the wallet that originally paid
   them. That may be a sponsor. Do not subtract those funds from the fee or
   count them as available to pay it before removal.
7. Name the source of the coin label and units. When the node publishes
   them, require agreement with the app's network settings. If the node
   omits both, use those explicit settings and label that source.
8. Give the user these states and remedies:

   | State | Display and action |
   |---|---|
   | Lookup running | Progress text; removal disabled |
   | Read failed or timed out | Explain the failed check; **Check fee again** |
   | Coin name or units conflict | Explain the mismatch; check app network settings |
   | Estimate is one minute old | Hide it; **Check fee again** before continuing |
   | Fresh estimate | Show amount and payer; require **REMOVE** |
   | Pre-sign estimate increased or request details changed | Show an inline review error; clear **REMOVE**; require a fresh check |
   | Saved request needs attention | Keep removal disabled; use its existing status check |

9. Clear the typed approval whenever the user requests a new estimate.
   Hide cached amounts during a failed refresh. Do not update the price
   silently behind an already entered confirmation.
10. On confirmation, capture the reviewed fee and wallet identity, take the
    existing same-origin lock, and check finalized key ownership. Rebuild and
    estimate the removal call. Require the same wallet, key, chain, venue,
    encoded call, runtime version and token units; the new fee must be no
    greater than the reviewed estimate. Then ask the owning wallet to sign
    that freshly estimated call with zero app-added tip.
11. Treat one minute as the review freshness limit only. Fees can still
    change while the wallet is open or before inclusion. The user's wallet
    remains the final approval step; there is no on-chain fee ceiling here.
12. After signing, preserve increment 7's behavior: save the public hash
    before broadcasting once, keep uncertain results visible, and never
    infer rejection from a missing receipt. Status checks never resend.
13. When the selected wallet changes, close its removal review. A late
    estimate must not appear under the new wallet. Removing only a local
    key copy must not trigger any fee request.

## Backend and library compatibility

| Verified source | Consequence for this implementation |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `remove_proxy` | The owning wallet signs; the call removes access and releases the key deposit to its recorded payer |
| `runtime/src/lib.rs`, `TxExtension` | `ChargeTransactionPayment` is part of a signed transaction; removal is not a sponsored gateway action |
| `runtime/src/lib.rs`, transaction-payment configuration | `FungibleAdapter<Balances, ()>` charges the native balance |
| `runtime/src/lib.rs`, `TransactionPaymentApi::query_info` | Estimate the actual encoded call through the runtime instead of a fixed frontend fee |
| `node/src/chain_spec.rs`, `properties()` | The development node omits `tokenSymbol` and `tokenDecimals`; support explicit frontend metadata and label its source |
| Installed Polkadot API `paymentInfo` | Uses a fake signature internally for estimation, with no wallet request or broadcast; the original call is unchanged |
| Installed Polkadot API `ChainProperties` | Token properties are optional codec vectors; do not use registry defaults to fill absent metadata |

No backend API, pallet or runtime change is required. Optional node token
properties must both exist, contain one token and match the configured symbol
and decimals. Incomplete, ambiguous or conflicting metadata fails the check.
A failed properties RPC is not treated as omitted metadata.

The fee reader checks genesis before creating a call, rejects runtime-version
changes during estimation, bounds its wait to 15 seconds, and preserves u128
fee values as decimal strings. `paymentInfo` estimates current runtime state;
it is not described as an independently verified or finalized fee guarantee.

## Review the code in this order

1. `src/core/utils/orderbookService/venue/removalFee.ts`: runtime fee reader,
   genesis and metadata checks, exact codec values, timeout and call retention.
2. `src/lib/account/removalFee.ts`: the one-minute review limit and comparison
   of the approved request with the fresh call and estimate.
3. `src/core/utils/orderbookService/venue/service.ts`: read-only quoting and
   mandatory validation immediately before signing the same estimated call.
4. `src/lib/account/deviceRemoval.ts` and
   `src/core/hooks/useRemoveProxyAcccount.ts`: captured wallet/review fields,
   propagation of actionable fee errors and unchanged durable recovery.
5. `src/core/hooks/useRemovalFee.ts`, `src/pages/TradingAccounts.tsx` and
   `src/copy/deviceRemoval.ts`: scoped query, timed expiry, inline remedies,
   exact-unit display and shared plain-language copy.

## Decentralization and IPFS requirements

1. Obtain the fee directly from the configured chain RPC in the static client.
   Do not introduce an application fee server, sponsor or hosted receipt service.
2. Require no gateway authentication, cloud login or local trading private
   key for the fee read. The owning wallet supplies the eventual signature.
3. Keep fee reviews in memory. The existing public recovery record format
   stays at version 1; old pending removals remain readable after this update.
4. Retain origin isolation, relative assets and hash routes. Validators can
   build and serve the same static package with their own configured endpoints.
5. Describe the node as a data source. Genesis and metadata checks do not
   prove an untrusted node's consensus or storage. Network settings supply
   token labels when that node does not publish them.
6. Preserve independent deletion of key files and backups. Neither quoting
   nor chain removal deletes local keys or remotely held copies.

## Self-review findings and fixes

- Treating registry token defaults as chain facts would invent a symbol and
  decimal scale on the backend dev node. Real `ChainProperties` fixtures now
  cover absent, incomplete, conflicting and multiple-token metadata.
- A fee error originally left the previously reviewed amount visible. A
  failing rendered test caught it. The old amount is now hidden until a fresh
  check, and the typed confirmation is cleared.
- A wallet object can change while a chain read is pending. A failing test
  showed that the controller passed the changed address to preparation. It
  now captures the selected address and signer reference before awaiting.
- Tests now prove that a missing or expired review, an increased fee, an
  upgraded runtime, another wallet or another key prevents signing and sending.
  Deliberately bypassing the service review guard made these tests fail.
- Pending recovery must not depend on the newly added fee RPC. The service
  integration test checks an uncertain request after fee reads begin failing,
  without a second signature or broadcast.

## Validation

The initial rendered test failed on the absent fee display. Additional
regressions were observed before their fixes. Boundary tests use real
Polkadot `ChainProperties`, `RuntimeDispatchInfo`, Option, Header and Phase
codecs. Integration tests cover quote, recheck, signature, public persistence,
submission and finalized access/receipt reads with no gateway fetch.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 140 files, 1,928 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed; 17 shipped files checked |
| IPFS production build and verification | Passed; 20 package files checked |
| `git diff --check` | Passed |

The IPFS build used fixture endpoints and recorded the uncommitted source
state in its manifest. No package dependency or lockfile change was needed.
Existing dependency and bundle-size warnings remain. No live wallet
transaction, visual-browser qualification, IPFS pin or deployment is claimed.

## Remaining work and limits

1. Historical receipt recovery beyond 32 recent finalized blocks remains the
   next recovery task. Old, pruned or dropped requests can still stay pending.
   Do not expire or force-clear them using the fee quote's one-minute lifetime.
2. This estimate is not a balance sufficiency check. Do not claim that the
   wallet can pay without accounting for current locks, holds and fee rules.
3. Scope editing and renewal, authoritative per-key usage and captured-window
   data remain separate work from the earlier implementation guides.
4. Qualify real wallets on an isolated IPFS origin and a validator-run node:
   tiny fees, fee changes, declined approval, insufficient native funds,
   disconnected submission, reload and unchanged key backups. Local rendered
   tests and builds do not constitute live-wallet or visual-browser validation.
