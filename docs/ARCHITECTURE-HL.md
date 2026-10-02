# Mitrio - High-Level Architecture

v0.1 · 2026-08-06 · companion to PRD.md and ARCHITECTURE-LL.md

## 1. System context

```
                        ┌─────────────────────────────────────────────┐
                        │              SHARED BACKEND                 │
  ┌──────────┐          │  ┌───────────────┐   ┌───────────────────┐  │
  │   OFE    │─GraphQL──┼─▶│ Rust GraphQL  │──▶│  Order engine +   │  │
  │ (hestia) │  ws+http │  │    server     │   │  DynamoDB tables  │  │
  └──────────┘          │  └───────────────┘   └───────────────────┘  │
  ┌──────────┐          │  ┌───────────────┐   ┌───────────────────┐  │
  │  MITRIO  │─GraphQL──┼─▶│ same server   │   │ Aksum solochain   │  │
  │          │──wss─────┼──┼───────────────┼──▶│ (ocex, assets,    │  │
  │ (this    │          │  └───────────────┘   │  pallet-hyperbridge)│ │
  │  repo)   │─UDF──────┼─▶ datafeed.polkadex.ee (candles)          │  │
  └──────────┘          │     Hyperbridge (ISMP) ⇄ Sepolia/EVM +    │  │
        │               │     Polkadot ecosystem                     │  │
        └── viem/wagmi ─┼─▶ EVM RPC failover list (free-first,      │  │
                        │     keyed Google endpoints last)           │  │
                        └─────────────────────────────────────────────┘
```

One backend stack, two frontends with distinct fates: **OFE (testnet) is the
laboratory; MM is the sole mainnet product.** OFE never ships to mainnet; MM
never runs a public testnet (stealth build, mainnet-first launch - PRD §5.4).
The testnet backend behind OFE is MM's integration environment for the whole
build. **MM never gets its own backend paths** - any capability gap discovered
while building MM is filed against the shared backend (owner: Tejas/Harsh)
and proven in the OFE lab first, then arrives in MM via the core re-sync.

Mainnet at launch bridges **every Hyperbridge-supported chain** - the EVM set
(Ethereum, L2s, BSC, Polygon, ...) and the Polkadot ecosystem - with multiple
token pairs listed. The chain/route/token set is a config registry, not code
(see ARCHITECTURE-LL §5): Hyperbridge adding a chain must be a config change.

## 2. The five governing decisions

### AD-1 Keep the Vite SPA; do not port to Next.js
MM is a Vite + React 18 + react-router SPA, built to static files and served by
nginx on a VPS (AD-14). It has no SSR need (a trading app is auth-gated and
data-live; SEO applies only to the landing page). Porting to Next.js would buy
consistency with OFE at the cost of weeks, and OFE's Next-specific scars
(build-time env baking, PWA
fallback quirks) are problems MM simply doesn't have. The landing page can be
pre-rendered by Vite at build time if SEO demands it.

### AD-2 Data layer: re-sync the vendored core from OFE, keep it vendored, add a drift guard

> **Superseded 2026-08-07 by the fork (FORK.md).** `src/core` is MM's own code now and is edited directly; the sync script and drift guard below were deleted. Kept as the record of what was decided at the time.
MM vendored `@orderbook/core` at `src/core` and the copy is now stale against a
backend that no longer exists (AppSync-era transport, pre-fix error handling -
see PARITY-MATRIX.md). Three options were considered:

- (a) alias to the sibling repo's `packages/core` as source - zero drift, but
  couples two repos' dependency trees (React 19 vs 18, polkadot-api versions)
  and breaks standalone CI/deploy;
- (b) publish core as `@mitra/orderbook-core` - correct long-term, but the
  npm-scope migration (@mitra/*) is itself in flight and this puts a release
  process on the critical path;
- **(c) re-vendor now + scripted sync check - chosen.** A
  `scripts/sync-core.sh` copies `packages/core/src` + `packages/format/src`
  from the OFE checkout, applies the (tiny, documented) shim patches, and a CI
  check fails when the copy drifts more than a declared allowlist. Drift is
  what made the current mess; the guard is what makes (c) safe. Revisit (b)
  once @mitra publishing is routine.

### AD-3 UX architecture: Simple and Pro are views over one hook layer
Exactly as the design package specifies and MM's Trade.tsx already scaffolds:
`SimpleTrade` (amount-only market orders) and `ProTerminal` (full orderbook
terminal) both call the same `useCreateOrder`/`useOrderbook` hooks. No
duplicate order paths. The Simple view is the default route for P1; Pro is one
toggle away and remembers the choice.

### AD-4 The one-balance model is a display-layer contract with one escape hatch
The chain keeps two accounts; MM's UI presents one balance defined as
`funding + trading`, decomposed internally into **available now** (spendable
for the current action) and **settling** (in-flight bridge or snapshot
withdrawals). Every action knows which account it spends from and triggers the
funding↔trading hop itself, reusing OFE's tested `computeCoverableShortfall`
logic. Whether the hop needs a signature is chain-side question D-1 (PRD §7);
the UI is designed so either answer fits (silent hop, or one inline confirm).
Advanced mode exposes the raw two-account view - the escape hatch that keeps
the abstraction honest.

### AD-5 Error honesty and test discipline are ported as architecture, not culture
The five tested modules that encode this week's OFE lessons -
`userActionResponse`, `writeError`, `apolloErrors`, `pageEnvelope`,
`knownMarkets`, plus `listState` and the format package - arrive with the core
re-sync **with their tests**, and MM CI runs them from day one. A failed read
never renders as empty; a failed write never toasts success; engine messages
reach the user verbatim.

## 3. Component map (target)

```
src/
  core/        ← data layer, forked from OFE 2026-08-07 (FORK.md): providers, hooks,
                 orderbookService (read/write strategies), graphql, validations
  format/      ← display formatting, forked with core (tested)
  lib/
    hyperbridge/  ← bridge clients + rpcTransport failover (synced from OFE)
    balance/      ← NEW: one-balance selectors (available/settling), hop
                    orchestration (wraps useDeposit/useWithdraw + shortfall)
    onboarding/   ← NEW: one-signature setup orchestration (key gen, proxy
                    registration, gas seed) with resumable state machine
  features/    ← page-level flows: connect, simple-trade, pro-terminal,
                 add-money, activity, advanced
  ui/          ← Mitrio component kit (tokens from the design-package brand
                 guide, re-skinned to the Mitrio palette)
  pages/       ← thin route shells only
  config/      ← env access in ONE module; Vite define allowlist
```

## 4. Environments and deployment

- **Dev**: `vite dev` against testnet backend; faucet enabled.
- **Staging**: VPS + nginx, `staging.mitrio.exchange`, testnet backend,
  Sentry env `mm-staging`.
- **Prod**: `mitrio.exchange`, mainnet backend (post R3 gate), Sentry `mm-prod`.
- Env conventions ported from OFE (NFR-3): reference env file outside the
  repo, keyed RPC URLs only there, free-first failover order, a credential
  scan in the build script, and an env-key completeness check against the
  Vite define allowlist (the SPA analogue of the Dockerfile-ARG guard).
- Deploy is `yarn build` plus an nginx vhost; `deploy/nginx.conf.example`
  carries the two settings that fail like app bugs (the SPA fallback, and
  `no-store` on `index.html` against long-cached hashed assets). There is no
  wrangler config and no `yarn deploy`: AD-14 removed that path rather than
  leave a second, wrong one in the repo.

## 5. Security posture

- The trading key is the crown jewel: generated client-side, encrypted at
  rest (password), never leaves the device except via user-initiated export or
  encrypted Drive backup. Its scope is trade-signing only, until/unless D-1
  widens it - any widening requires explicit security review (R3 gate).
- Proxy revocation is a first-class Advanced action.
- WalletConnect/Reown project domains must include mitrio.exchange (OFE's CSP
  lesson); Google RPC key referrer allowlist gains `https://*.mitrio.exchange/*`
  when the domain goes live.
- Compliance gate (excluded jurisdictions) before any mainnet exposure.

## 6. What MM explicitly does not do

No Thea, no XCM, no parachain-era assets or copy. No second backend. No
custom candle pipeline (UDF gateway only). No LMP/rewards in v1. No mainnet
until D-1/D-2 are answered and the proxy-key handling passes review.
