# Frontend increment 6: see what linked keys can do

## Scope and review order

Branch: `feat/ux-device-access`, based on `f12403a`, the merge of PR #5 into
`venue/api-scope-reasons`. Backend reviewed locally at
`738a2c50efc49c2319563958bbf38217831754b8`.

This increment makes installed access understandable on Wallet > Trading
accounts. A connected wallet can inspect linked keys even when this browser
holds none of them. Reading asks for no signature and makes no transaction.

Review these files in order:

1. `src/core/utils/orderbookService/venue/deviceAccess.ts`: public finalized
   reads, genesis and ownership checks, strict SCALE decoding and exact numbers.
2. `src/core/hooks/useDeviceAccess.ts` and `src/core/hooks/venueQueries.ts`:
   wallet/chain/venue query identity, refresh and invalidation.
3. `src/components/account/DevicePermissions.tsx` and `src/copy/deviceAccess.ts`:
   installed limits, unlimited states, expired access and plain-language copy.
4. `src/pages/TradingAccounts.tsx`: loading/error/empty separation, local key
   presence, backup access during node failure and runtime key counts.
5. `src/lib/account/removal.ts`: explicit runtime slot input and corrected
   removal consequences. The existing removal transaction flow is not replaced.

## User-facing instructions

1. Open Wallet > Trading accounts after connecting a wallet.
2. Read the last checked chain height and the number of linked key slots used.
   Choose **Check for changes** to request a fresh finalized read.
3. For each linked key, show these facts separately:

   | Fact | Display rule |
   |---|---|
   | Key in this browser | Say **Key stored in this browser**, or explain how to restore a backup |
   | Allowed pairs | Name the pairs; an empty scope list says **Every pair** |
   | Per-trade cap | Exact amount in the price coin when its units are known |
   | Total cap | Configured cap, with an explicit statement that room left is unknown |
   | End height | Exact height; at or beyond it, show **Time limit reached** |
   | Missing caps or expiry | Say **No limit set** or **No end date set** |
   | Local key outside this wallet's list | Say it is not linked to this wallet; retain backup and local deletion |

4. Keep a zero cap visible as zero. Do not hide it with a truthy check.
5. If coin metadata is absent or unusable, display the exact smallest-unit
   amount and asset IDs. Never guess decimals. Put raw caps and market IDs in
   **Network details** even when friendly values are available.
6. For all-pair or multiple price-coin scopes, show raw-unit caps and explain
   the shared units. The backend sums raw quote amounts across orders; separate
   per-coin allowances or a combined dollar balance would be misleading.
7. Keep the two removal actions separate. A chain removal requests access
   removal everywhere; local deletion only removes this browser's copy. The
   inherited chain-removal flow also deletes the local key and a linked cloud
   backup, where present. The confirmation now names that consequence.
8. When a node read fails, show **Try again**. Hide previously cached access,
   expiry and slot counts. Keep local backup, restore and deletion tools
   reachable, labelled with unknown chain access. Never turn failure into
   **No keys are linked**.

## Backend contract

| Backend source | Required interpretation |
|---|---|
| `pallets/venue-settlement/src/types.rs`, `AccountInfo` | `Accounts` provides the linked proxy addresses |
| Same file, `ProxyRecord` | Each `ProxyOwner` must exist and name this wallet before its scope is displayed |
| Same file, `ProxyScope` | Empty markets mean every market; `None` means no limit; zero is a real cap |
| `engine/venue-core/src/types.rs`, `ProxyScope::expired_at` | Expired when the engine's block is greater than or equal to `expires_at` |
| Same file, `ScopeRecord` | Per-key `daily_window` is captured when the scope is set |
| `engine/venue-core/src/state.rs`, `rolling_notional` | Usage belongs to the engine's per-key rolling history, not this browser's history |
| `engine/venue-core/src/matching.rs`, `check_scope_notional` | Caps use quote-asset smallest units and exact integer comparisons |
| `pallets/venue-settlement/src/lib.rs`, runtime config | Read `MaxProxies` and `DailyWindow` at the finalized head; no fallback to a fixed three slots |

The reader uses one finalized hash for all storage and constants, checks the
configured chain genesis, and bounds the overall read to 15 seconds. It does
not substitute best-head metadata for missing finalized constants. A missing
record, malformed field or wrong owner fails the whole access read.

Amounts remain decimal integer strings. Expiry comparisons use `BigInt`;
neither a u128 cap nor a u64 expiry passes through a JavaScript floating-point
number. Asset labels and friendly decimal formatting use the existing venue
catalogue, not a new service; raw chain values remain inspectable without it.

The current backend does not expose the per-key usage/window information in
the account API reviewed here. Today's `DailyWindow` is therefore shown only
as the rule for new limits, with the existing key's window explicitly unknown.
No new backend endpoint is required for this increment.

## Decentralization and IPFS constraints

1. Keep access reads in the static client, using the configured RPC node. No
   application server, sponsor, centralized recovery store or cloud login is
   required by this view.
2. Keep ownership and access rules on chain. A locally stored key does not
   prove current chain permission, and chain registration does not prove a
   private key exists in this browser.
3. Preserve the independent build, hash routes and origin boundary from
   [increment 5](UX-IMPLEMENTATION-05.md). This change adds no hosting dependency.
4. Do not copy private keys, passwords or recovery records between origins.
   A new IPFS gateway can read public access with the same wallet address,
   but still needs explicit backup restoration or new-key setup to trade.
5. Do not describe an RPC response as independent cryptographic verification.
   Genesis and consistency checks constrain mistakes; the selected node can
   still be stale or dishonest. Provider selection and verified reads remain
   follow-up work. Chain access and engine catch-up are also distinct.

## Self-review findings

- The fastest assumption was that today's `DailyWindow` described every key.
  Backend `ScopeRecord` disproved it. The UI now distinguishes the current
  setup rule from the unknown per-key window instead of claiming a reset time.
- Hiding the entire page after a failed read would have blocked local backup.
  Local tools now remain available without inventing chain registration.
- String equality would list one key twice across SS58/hex presentations.
  Byte comparison preserves the local spelling for keyring operations.
- A background refresh could leave an already-open chain-removal prompt for
  a key no longer linked. A failing rendered-page test reproduced the issue;
  the prompt now disappears when the finalized list no longer contains it.
- Existing removal copy promised permanent revocation, three slots and a
  PDEX fee. It now describes the request, runtime capacity and wallet fee.
- The rolling-cap explanation now names requests that pass the rules. Refused
  requests do not consume the engine's allowance; accepted limit orders can
  consume it even when nothing trades. Setup and installed-access copy agree.
- The existing export provider catches some file-generation errors, and the
  existing write flows do not provide durable ambiguous-result recovery.
  This increment tests availability of their controls, not successful backup
  delivery or a redesigned removal transaction. Address these before claiming
  complete device-management parity.

## Validation

Reader and component suites were introduced before implementation. Changed
slot-count and rendered-page expectations failed against the prior behavior.
Real Polkadot `TypeRegistry` fixtures model `Option<AccountInfo>`,
`Option<ProxyRecord>` and nested scope options.

The checks cover exact u128/u64 values, zero and missing caps, expiry boundaries,
dynamic runtime limits, wrong chain and owner, missing/malformed records, read
timeouts, node failure and retry, old-wallet late responses, cross-format key
identity, account-change invalidation and stale removal prompts.

Final local checks used Node 22.23.4:

| Check | Result |
|---|---|
| Full Vitest suite | 132 files, 1,785 tests passed |
| Node IPFS package tests | 6 passed |
| TypeScript and repository guards | Passed through `scripts/preflight.sh` |
| Hosted production build | Passed, 17 shipped files checked |
| IPFS production build and verification | Passed, 20 package files checked |
| `git diff --check` | Passed |

Existing dependency annotation/eval and chunk-size warnings remain. The IPFS
check used fixture endpoints and recorded the working-tree changes in its
manifest. This is build and rendered-component validation, not a live gateway,
wallet or visual-browser qualification. The previous iteration's Chrome launch
failed in this environment; no successful visual browser run is claimed here.

## Next implementation instructions

1. Add a backend read contract for per-key scope revision, captured window,
   usage and the engine's observed finalized height. Do not reconstruct usage
   from local orders or an incomplete history window.
2. Build reviewed edit/renew flows using `set_proxy_scope`. Reuse the existing
   wallet approval and exact finalized confirmation pattern; preserve public
   pending-operation data before sending, and do not replay ambiguous writes.
3. Give removal the same durable requested/pending/finalized/unknown states.
   Confirm `ProxyOwner` absence on the expected chain, then distinguish engine
   catch-up. Keep key deletion and backup deletion explicit and recoverable
   where possible. Fix backup/export error propagation in that same lifecycle
   pass, with real rendered behavior and file-generation tests.
4. Qualify this screen in a real browser at an isolated IPFS origin with a
   validator-operated RPC, including wallet switching, a node outage, a key
   created elsewhere and an expired scope. No production transaction or IPFS
   publication is part of this increment's automated validation.
