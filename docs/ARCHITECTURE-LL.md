# Mitrio - Low-Level Architecture

v0.1 · 2026-08-06 · implementation companion to ARCHITECTURE-HL.md.
File paths cite today's tree; "OFE" = `../Orderbook-Frontend`.

**Sections 1, 3.1 and 7 describe the engine era** (the shared GraphQL backend,
the vendored core and its re-sync) and are kept as the record. Since October
2026 the app trades on the venue; §8 describes the data layer as it is.

## 1. Core re-sync mechanics (Phase 0, everything depends on it)

### 1.1 What gets copied
```
OFE packages/core/src   → src/core     (delete first, then copy)
OFE packages/format/src → src/format
OFE apps/hestia/src/lib/hyperbridge/rpcTransport.{ts,test.ts}
                        → src/lib/hyperbridge/
```
This brings, with their tests: `userActionResponse`, `writeError`,
`apolloErrors`, `pageEnvelope`, `knownMarkets`, the Apollo-4 client
(`helpers/graphql.ts`, token-keyed cache), `graphqlCompat` (errors forwarded),
and the AppSync-era transport **removed** (`USE_NEW_BACKEND`, Amplify).

### 1.2 The shim patches (the ONLY allowed divergences)
Kept in `scripts/core-patches/` as unified diffs, applied by `sync-core.sh`:
1. `next/navigation` → alias to `src/shims/next-navigation.tsx` (exists; keep).
2. `process.env.*` reads → work via Vite `define` (exists in vite.config.ts;
   extend the allowlist as core gains vars - see §5).
3. React 18: OFE core must not import React-19-only APIs; today it doesn't.
   CI runs `tsc` under MM's React 18 types to catch future breakage.

Anything else that "needs" patching is a bug to fix in OFE core, not a patch.

### 1.3 Drift guard
`scripts/check-core-drift.sh` (CI + preflight): re-runs the copy into a temp
dir, applies patches, diffs against `src/core`. Non-empty diff outside the
patch allowlist fails the build with the file list. This is the mechanism that
prevents a second "stale vendored core" incident.

### 1.4 Package/dependency deltas required by the re-sync
Remove: `aws-amplify`, `@aws-amplify/api`, `@aws-amplify/auth`.
Align: `@tanstack/react-query` ^5 (already), `@apollo/client` 4.x (already),
`graphql-ws` (already). Verify `@polkadot/api` 11.x satisfies the synced
core's usage (OFE runs newer; the `Init.js` unhandled-rejection listener from
OFE's provider must come along). Add dev: `jest`, `ts-jest` with the **plain
JS jest.config** pattern (a `.ts` config needs ts-node - known trap).

## 2. New modules (the differentiators)

### 2.1 `src/lib/balance/` - one-balance model
```ts
// selectors.ts (pure, tested)
type UnifiedBalance = {
  total: number;            // funding.free + trading.free
  availableFor: {
    trade: number;          // trading.free
    bridgeOut: number;      // funding.free (+ coverable from trading)
    transferOut: number;
  };
  settling: SettlingItem[]; // in-flight: bridge legs, snapshot withdrawals,
                            // ready-to-claim (surfaced, never hidden)
};
```
- Builds on `useFunds` rows (funding = `onChainBalance` per asset, trading =
  `free`); reuses OFE's `computeCoverableShortfall`, `ceil8`,
  `totalFundingNeeded` verbatim (they are already import-free and tested).
- `hopOrchestrator.ts`: given an action and amount, decides
  none|funding→trading|trading→funding, executes via `useDeposit`/
  `useWithdraw`, exposes a state machine mirroring OFE's
  `moveFromTradingModal` steps (`consent|submitting|settling|done|error`) so
  the UI can render either a silent progress chip (if chain answer D-1 = no
  signature) or one inline confirm (if signature required). **The state
  machine is identical in both worlds; only the consent step toggles.**

### 2.2 `src/lib/onboarding/` - one-signature setup
Resumable state machine persisted to localStorage (crash/refresh-safe):
```
detect-extensions → pick-account → [D-2 gate: fund-or-faucet]
  → generate-trading-key (client-side, encrypt w/ password)
  → register-proxy (ocex extrinsic; batched with gas seed if runtime allows
     utility.batchAll, else sequential with progress)
  → verify (poll proxy registered) → done
```
Each step idempotent and re-entrant: on reload, the machine inspects chain
state (extension present? proxy registered? key in storage?) and resumes.
Failure surfaces the extrinsic's `dispatchError` verbatim (via
`signAndSendExtrinsic`, already strict). Testnet: fund-or-faucet step calls
the faucet API (port OFE's client + address self-heal).

### 2.3 `src/features/activity/` - plain-language feed
Pure mapper (tested) from `Order`/`Trade`/`Transaction` records to sentences:
`{ verb: "Bought", amount, asset, counter, when }` grouped by day. Reads the
existing history hooks; no new queries.

## 3. Key flows (sequences)

### 3.1 Place order (Simple)
```
SimpleTrade → useCreateOrder.mutate
  → writeStrategy.placeOrder (token = tradeAddress)
    → sendQueryToAppSync → graphqlCompat.sendMutation (Apollo, errors forwarded)
    → interpretUserActionResponse(payload, errors)   // hex id = success
  onError → toast(engine message verbatim)
  onSuccess → optimistic pending row; truth arrives via subscribeOrders
```
Invariants (tested in core): no fake success; `errors` outrank payload;
subscription updates the openOrders cache keyed by the SAME address basis the
list reads (mainAddress w/ flag, tradeAddress without).

### 3.2 Add money (bridge in) with auto-forward
```
BridgeForm (EVM source) → transferTokens (viem, rpcTransport failover,
  retryCount 1, free-first)  → Hyperbridge settles → funding credited
    → balance/settling shows "arriving ~2-3 min" (poll onChainBalances, 12s)
  on arrival:
    if PDEX < 1.5 → autoswap slice (surface as reassurance; liquidity-fail
                    copy per PRD D-4)
    hopOrchestrator: funding → trading   [D-1 determines silent vs confirm]
  → one balance updates; activity row "Added 500 USDC"
```

### 3.3 Bridge out with shortfall cover
Reuses OFE's flow exactly: `totalFundingNeeded` → `computeCoverableShortfall`
→ (consent) → `useWithdraw` → poll funding → proceed. Copy changes ("moving
your funds" not "trading account withdrawal"); logic identical.

## 4. UI kit and branding

- `src/ui` is 1 file today; build the Mitrio kit as tokens-first:
  `tokens.css`, re-colored for Mitrio, derived from
  `design/Mitra Markets Brand Guide.dc.html` (the export keeps its handover
  filename - see README, "Naming in these documents"). Then ~15 primitives
  (Button, Card, Input, Segmented, Tabs, Modal, Toast via sonner, Table, Stat,
  Skeleton, EmptyState...). Functional trading colors (`--up`/`--down`) are
  never brand-recolored.
- Every empty state uses the three-reason contract from OFE
  (`empty | disconnected | failed`) - port `listState.ts` + tests.
- Number rendering: ONLY through `@orderbook/format`'s `formatDisplay`
  (scientific-notation and dust rules already encoded + tested there).

## 5. Config and env (SPA analogue of OFE's guard rails)

- All env access via `src/config/env.ts`; components never read
  `import.meta.env`/`process.env` directly.
- `vite.config.ts` define-allowlist == the keys in `env.ts`; a build-time
  check fails on mismatch (analogue of Dockerfile-ARG/turbo sync).
- Reference files outside the repo (like `orderbook-fe.env.testnet`):
  `../mitra-markets.env.integration` (testnet backend, the OFE lab) and later
  `../mitra-markets.env.mainnet`. Contents: GRAPHQL_URL/WS, datafeed
  URL+secret, bridge registry pointer, Sentry DSN/env.
  Credential-shaped-string scan runs in `build`.
- **Bridge chain/route/token registry** (replaces OFE's single hardcoded
  Sepolia route): `src/config/bridgeRegistry.ts` typed registry, contents
  loaded from a JSON config per environment -
  `{ chains: [{id, type: evm|substrate, chainId/wsUrl, ismpHost,
  consensusStateId, rpcUrls[] (free-first, per-chain), nativeCurrency }],
  tokens: [{id, ticker, displayTicker (WETH→ETH), decimals, perChain:
  {address?, hftAddress?, assetId?} }], routes: [{source, dest, tokens[],
  relayerFeeRate, timeout, indexerUrl}] }`. All five viem call sites and the
  chain selector read the registry; adding a Hyperbridge chain = adding a
  JSON block. Per-chain RPC lists follow the settled failover policy (free
  endpoints first, keyed last, `retryCount: 1` when >1 endpoint).
- `deploy/nginx.conf.example`: a 443 server block for `mitrio.exchange` plus a
  80-to-443 redirect, `try_files $uri $uri/ /index.html` for the SPA fallback,
  `Cache-Control: no-store, must-revalidate` on `index.html`, and
  `public, immutable` + `expires 1y` on `/assets/`. Staging is the same block
  with the host swapped. Superseded the planned `wrangler.toml` when AD-14
  moved the deploy target to a VPS.

## 6. Testing layout

- Same pattern as OFE: decision logic in import-free `.ts` modules, tested
  with jest; components stay thin. Vitest is the Vite-native choice BUT the
  synced core tests are jest - run **jest for src/core + src/format** (configs
  come with the sync) and **vitest for src/lib + src/features** to keep Vite
  ergonomics. Both in `yarn test`; CI runs both plus `tsc` and the drift guard.
- Minimum new suites at R1: balance selectors, hopOrchestrator state machine,
  onboarding state machine (resume paths!), activity mapper, env allowlist
  check.

## 7. Known hazards carried from this week (do not relearn)

- Engine reply is an opaque string, not the Lambda JSON envelope.
- Apollo 4: GraphQL errors on `result.error` (singular), resolve not reject.
- One unknown market id must cost one row, never the list.
- `getMarkets` silently drops pairs whose assets are missing - MM QA on
  known-good pairs (4-6, 5-6, 3-PDEX, PDEX-2) until chain-side P1 lands.
- Order rows' `u` field currently carries quantity, not address (backend bug,
  reported) - do not key anything on it.
- `String(1e-8)` renders scientific; always `formatDisplay`.
- WalletConnect metadata URL + Reown allowlist must match the served domain.
```

## 8. The data layer on the venue (October 2026)

### 8.1 Modules
- `src/venue/`: the venue client, import-light and tested against the
  gateway's documents and the release binary's dry run. `rest` (the `/v1`
  surface), `stream` (the six streams), `codec` and `signer` (the SCALE each
  request is signed over, bound to the genesis hash and the venue id),
  `session`, `nonce`, `wire` (total parsers), `errors`, `config`.
- `src/core/utils/orderbookService/venue/`: the adapter. `units` (exact
  conversions between lots, ticks and smallest units and the decimals a person
  reads), `mapping` (the gateway's forms as the app's `Market`, `Order`,
  `Trade`, `Ticker`, `Balance`), `chain` (the settlement chain over one
  connection: the pallet's registry, keys, deposit log and claim records, and
  the calls the funding wallet signs), `funds` (a withdrawal's lane and a
  deposit as list rows), `service` (the one object the hooks and providers
  call).
- The hooks keep the interfaces the screens use; no component knows the venue.

### 8.2 Reads and sessions
Market reads are public. An account's orders, fills, balances and withdrawals
are read through a session the trading key opens by signing the gateway's
challenge (api.md §4). The session's main account is checked against the one
selected; a key saved without a password opens by itself, one with a password
is reported as locked. The token is kept per tab in sessionStorage until it
expires or the key is removed (ARCHITECTURE-HL §5). Resting orders are paged in
full; each history row is corrected by the resting orders and the account's
recent fills, because the gateway's history says what an order was at entry.

### 8.3 Streams
The subscription provider follows the book and trades of the market in view,
every ticker on one socket, and the account's orders and balances; the orders
stream is a trigger, and the read that follows carries the notices. Account
streams carry the token as the subprotocol list `venue-session, <token>`. A
socket silent for 45 s is dropped and reopened from its snapshot; streams back
after a drop are announced once, so what no stream carries is read again. The
withdrawals stream has no GET behind it, so a read takes its snapshot.

### 8.4 Orders
An order is checked for whole lots and whole ticks before it is signed, signed
by the trading key with the account's next nonce (one retry on a stale one),
and a 202 the core rejected is an error with the core's reason. Nothing is
read again after a write: the account streams carry every write's orders,
balances and book messages, a bulk cancel's too (pallet spec §18.14 ruling 67).

### 8.5 Funds and trading accounts
- A trading account: `register` the first time, then `add_proxy`, both signed
  by the funding wallet: in one `utility.batchAll` where the runtime has it,
  as two signatures where it does not (the testnet's runtime has no Utility
  pallet), and the onboarding copy says which. `remove_proxy` to revoke it.
- A deposit: the pallet's `deposit`, in the asset's smallest units, credited by
  the venue at finality. The venue keeps no deposit history; the deposits list
  shows what the pallet's deposit log holds, since the last snapshot.
- A withdrawal: a request to the gateway signed by the main account through its
  wallet, with the account's nonce read through the trading key's session
  stored for the tab, so the key is not unlocked for it (a password-protected
  key with no session in the tab cannot give the nonce, and the request fails
  with the read's message). Once its snapshot is accepted, each leaf is paid
  by its own `claim_withdrawal` with the proof the gateway serves. The list
  shows each leaf's lane as the chain's record says: the fast lane while it
  has room, the slow lane from the block it opens, held under a dispute,
  returned to the trading balance when claims close, revoked, or claimed.
- Assets come from the pallet's registry, with symbols and decimals from the
  chain's asset metadata; the native token's from VENUE_NATIVE_SYMBOL and
  VENUE_NATIVE_DECIMALS.

### 8.6 Settings
The eight VENUE_* keys (src/config/envKeys.ts) name the gateway, its WebSocket,
the chain's RPC, the genesis hash, the venue id, the pallet and the native
token's symbol and decimals. The five without a default are required: a build
without one stops and names it, and `src/venue/config.ts` names one that is
malformed. The gateway answers another origin only when `gateway.cors_origins`
lists it, so a page reaches it on its own: `VENUE_GATEWAY_URL=/`, with /v1 and
its WebSocket upgrades forwarded to `VENUE_GATEWAY_UPSTREAM` by the dev and
preview servers (nginx in production). The chain's node is reached directly.

### 8.7 Hazards learned on the testnet
- A browser cannot read why an upgrade was refused; a stream that ends before
  its first message gives its token back as refused, and a new session follows.
- Node's built-in WebSocket fires only `error` after a refused upgrade, never
  the `close` a browser follows it with.
- polkadot.js emits `ready` once; after a reconnect only `connected`.
- Market ids join asset ids with `-` in the app and `_` on the wire; a market
  id never contains either inside an asset id.

