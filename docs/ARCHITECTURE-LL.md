# Mitrio - Low-Level Architecture

v0.1 · 2026-08-06 · implementation companion to ARCHITECTURE-HL.md.
File paths cite today's tree; "OFE" = `../Orderbook-Frontend`.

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
