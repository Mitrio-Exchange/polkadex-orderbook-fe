# UX implementation 23: move only the coins the wallet can spare

Status: implemented locally for review, based on merged PR #22,
`383d85a7ff46eb8bbbf39ffc48601a6902c006b4` on `venue/api-scope-reasons`.
Backend reviewed at `738a2c50efc49c2319563958bbf38217831754b8`.

## 1. Goal and user instructions

Fix a specific funding dead end: local-coin Max previously filled the entire
balance even though the settlement pallet requires that coin's account to
remain alive. Frozen assets and frozen accounts were also offered as movable.
Show these limits before the user opens the signing wallet.

User instructions:

1. Open **Add funds**, choose **In this wallet**, and pick a coin.
2. Wait while the app checks how much of that coin can move.
3. Read how much must stay in the wallet. That amount is separate from the fee.
4. Choose **Max**, or enter a smaller amount. Check **Left after this move**.
5. If the coin is frozen or locked, read the reason beside the amount field.
   The app cannot remove a network freeze or unlock a frozen asset account.
6. If the check fails, choose **Check coin limit again** when connected.
7. Choose **Move to trading**, then confirm in your wallet. A fresh check can
   stop the move before the wallet opens if the amount is no longer allowed.

No extra confirmation screen is added. A successful read, a fee quote and a
filled amount never send a transfer by themselves.

## 2. Screen and state instructions

| Observed state | Required behavior |
|---|---|
| Coin details and account readable, asset Live, account Liquid | Show the minimum to keep; enable Max for a positive movable amount |
| Asset Frozen | Explain that the coin is frozen on this network; block Max and submission |
| Asset Destroying | Explain that the coin is being removed; block Max and submission |
| Account Frozen or Blocked | Explain that this coin is locked in the wallet; block both actions |
| Account absent or balance zero | Say there are no coins to move |
| Balance at or below the minimum | Explain the minimum that must stay; do not call the balance zero |
| Checking, missing fields, malformed metadata or failed read | No numeric limit; block Max and submission |
| Failed refresh with a cached result | Treat the limit as unknown, not as the old movable amount |
| Different wallet, coin, endpoint, chain or runtime | Use the matching query; never borrow another context's result |
| Node disconnected or on another chain | Hide cached limits; the retry cannot run until the connection is suitable |
| Trading-to-wallet request | Keep the existing withdrawal flow independent of these deposit-only rules |

Implementation instructions:

1. Put limit messages near the amount field. Use status announcements for
   reads and alerts for known restrictions. Keep exact long amounts able to wrap.
2. Show the coin balance from the same snapshot as its limit. Do not combine
   a new minimum with a separately cached local balance.
3. Max fills the movable amount. An amount one unit over it must be rejected.
   Say **Choose a smaller amount or use Max**, rather than implying that the
   retained local coins pay the native network fee.
4. Quote the encoded local Max amount. Quote manual input separately, as
   before. Never subtract a native fee from a different coin's quantity.
5. Keep the local minimum in the remainder preview. The preview is an
   estimate, not a receipt or a guarantee that the transfer will be accepted.
6. Hide the preview for unknown or blocked local limits. Preserve the existing
   fee-unknown, wallet-read failure, busy and signing-wallet mismatch behavior.
7. Centralize new words in `src/copy/localDepositLimit.ts`; apply the existing
   sentence length, syllable, jargon and unsupported-promise checks.

## 3. Exact calculation and read instructions

The reviewed runtime uses `pallet-assets` 48.1.0, `Balance = u128`,
`Freezer = ()` and `Holder = ()`. For a live asset and liquid account:

`movable units = min(max(account balance - asset minimum, 0), asset supply)`

For example, with 10.000001 coins and a minimum of 1 coin, Max is 9.000001.
After that move, 1 coin remains. The native network fee is a separate cost.

1. Use exact BigInt units, bounded to u128, and asset IDs such as `local:7`.
   Never identify an asset by ticker or convert the limit through Number.
2. Read `assets.asset(id)` and `assets.account(id, wallet)` using `api.at`
   for one finalized block. Bound the whole read to ten seconds.
3. Decode the metadata's Option, Struct, Enum and u128 values. Require the
   actual `status` fields. Do not infer transfer permission from missing
   fields or the SDK's legacy `isFrozen` type definitions.
4. Accept a real absent account as zero. An absent asset, unknown status,
   invalid minimum, malformed number or read failure is an unknown limit.
5. Check cancellation after awaited operations, including after a block or
   metadata read. A late response must not continue reading or reach signing.
6. Scope the query by configured genesis, RPC endpoint, runtime version,
   wallet and asset ID. Refresh at the existing twelve-second funding cadence.
   Hide retained data during a new check or failed refresh.
7. In `useDeposit`, read the same limit afresh inside the existing bounded
   preparation, after checking chain identity and before requesting a signature.
   Do not rely on UI validation alone. Keep durable deposit recording before
   broadcast and all existing uncertain-send recovery behavior.
8. Invalidate the displayed limit when a deposit attempt settles, including a
   preparation refusal. Otherwise a freshly rejected Max could remain on screen
   until the next poll. A failed refresh must not rewrite a known send outcome.

## 4. Backend compatibility and decentralization

Primary code reviewed in the backend and its exact pinned Rust dependencies:

| Source | Contract used |
|---|---|
| `pallets/venue-settlement/src/lib.rs`, `deposit`, `do_deposit`, `transfer_keeping` | Deposit passes `Preservation::Preserve` to native and local transfers |
| `runtime/src/lib.rs`, assets configuration | u128 amounts and asset IDs; no override of the default Freezer or Holder |
| `Cargo.lock` | Pins `pallet-assets` 48.1.0 and `frame-support` 45.1.3 |
| `pallet-assets-48.1.0/src/functions.rs`, `reducible_balance` | Live asset, nonfrozen account, retained minimum and supply cap |
| `pallet-assets-48.1.0/src/types.rs` | Asset Live/Frozen/Destroying and account Liquid/Frozen/Blocked enums |
| `pallet-assets-48.1.0/src/lib.rs`, default configuration | Freezer and Holder are both `()` |

These checks cover the sender's local-asset limit in this reviewed runtime.
They do not model every deposit prerequisite: registration, halt state,
allowlist, pool cap, pending-log capacity, receiver restrictions and native
transaction-payment rules still apply. Native Max arithmetic remains the
existing implementation. A finalized snapshot may lag the latest state, and
state may change after the check or while the wallet is open.

Requalify this calculation if the runtime adds a custom Freezer or Holder.
Their extra held/frozen balances cannot be inferred from these two storage
records alone. Adding such a hook requires a corresponding verified read or
runtime interface; do not silently keep this formula as universal support.

All reads use the operator-configured chain connection. The calculation runs
in the browser and adds no hosted database, privileged relay, gateway route,
central balance service or private key storage. Validators can serve the same
static files over IPFS and configure their own nodes. The matching engine and
gateway need no changes. RPC responses remain node observations; this sprint
does not add a light client or independent proof of chain state.

## 5. Review findings and test instructions

1. The fastest wrong assumption would have been to subtract the native reserve
   from every asset. The pinned pallet instead defines a per-asset minimum;
   tests cover distinct native and local quantities and fee coins.
2. The installed SDK contains legacy `isFrozen` definitions. Tests instantiate
   actual Polkadot Option/Struct/Enum/u128 codecs with fields and enum ordering
   copied from the pinned Rust types, including frozen and blocked accounts.
3. Reading account and asset records at different heads could create a false
   limit. Read one finalized snapshot and assert the same-block calls.
4. Updating Max alone would leave manual entry and direct mutation calls open.
   Rendered tests reject one unit over; mutation tests reject a changed limit,
   read failure or freeze before signing and accept the exact current maximum.
5. Failed React Query refreshes retain data. Tests cover failed-cache reads,
   retries, runtime changes, wallet/coin changes and cancelled late responses.
6. Prior one-unit tests spent the entire local balance. Update fixtures to
   retain one minimum unit while still proving 38-decimal and large-value
   precision. Keep native, withdrawal, funding handoff and recovery tests.
7. A disconnected retry would be a no-op. Disable it until the chain connection
   can actually perform the check. Missing decimal details retain their own
   explanation instead of being described as an RPC failure.
8. Self-review found that a pre-sign refusal did not invalidate the new query.
   A failing cache-invalidation assertion reproduced it; settlement of the
   mutation now triggers a new limit read as well as existing funds refreshes.

Red tests observed the old mutation accepting frozen and over-limit amounts,
and the old form filling the full balance. Focused checks now exercise the
real limit and fee hooks together, without a real wallet signature or send.

Validation passed with Node 22 and the example test configuration:

| Check | Result |
|---|---|
| Full `scripts/preflight.sh` | Passed |
| Vitest | 178 files, 2,697 tests passed |
| TypeScript and repository guards | Passed |
| Node IPFS package tests | 6 passed |
| Hosted production artifact check | 17 shipped files checked |
| Static IPFS build and separate verification | 20 files verified |
| Whitespace and documentation paths | Passed |

The IPFS fixture records the merged base plus uncommitted changes; it was not
published. Existing advisories remain: missing `@polkadot/ui-settings` peer,
absent OFE checkout, dependency annotation/eval warnings and large chunks.
No live wallet or funded-transfer test was performed.

The maintained UX learnings copies were unavailable at the documented paths.
The full tracked copy matched the prior sprint commit. Sections 4.5 and 5.11
were reread, and the upstream check reported the absent OFE checkout.

## 6. Release qualification and next work

1. On the target testnet runtime, compare Max with a local-coin transfer that
   leaves exactly its minimum. Also check frozen asset, frozen account,
   blocked account, missing account and unfreeze recovery cases.
2. Exercise a balance or freeze change while the wallet prompt is open.
   Confirm truthful failed/unknown receipts and no automatic resend.
3. Test phone widths, keyboard navigation and screen readers with long amounts.
   Ask beginners to explain the retained coin amount and the separate fee.
   Readability checks alone do not establish Binance/KuCoin usability parity.
4. Repeat through independent validator RPC endpoints and isolated IPFS
   origins. Check a slow node, lost connection, reconnect and runtime upgrade.
5. Continue durable withdrawal request-to-ID mapping and recovery, verified
   trading-credit evidence, setup/bridge handoff and prior browser qualification.
   Do not use withdrawal request nonces as leaf IDs; see increment 22.

No funded test, live wallet action, backend edit, IPFS publication or deployment
is part of this local sprint. Submit the branch only when requested.
