# Mitrio - Scaffolding Handoff

2026-08-06. For the implementing model/developer. Read WITH: PRD.md,
ARCHITECTURE-HL.md, ARCHITECTURE-LL.md, BACKLOG.md. This file says what is
DONE, what is NEXT, and the rules that are not yours to change.

## 0. Environment preconditions (do these on a healthy machine first)

1. `yarn install` - node_modules on disk is a stale Drive snapshot; all
   `@aksumite/*` packages are missing from it (33 of the 85 typecheck errors
   are exactly that) and react-query may appear as v4. package.json is right;
   the install fixes it.
2. `git init` + first commit + push BEFORE touching code (E0-S1). This repo
   lost its .git in a folder rename and then lost files to a Drive sync event
   (see outputs/INCIDENT-2026-08-06-drive-sync.md). Never work here unpushed.
3. Verify: `node node_modules/typescript/bin/tsc --noEmit` reports ~52 errors
   (the code queue below), not hundreds. If you see @aksumite or jest-global
   errors, step 1 or the tsconfig test-exclusion regressed.

## 1. What is already done - do not redo

- `src/core` + `src/format` re-vendored from OFE via `scripts/sync-core.sh`
  (178 + 4 files). They carry the tested modules the whole app depends on:
  userActionResponse, writeError, apolloErrors, pageEnvelope, knownMarkets,
  the Apollo-4 client, plus `src/lib/hyperbridge/rpcTransport.ts`.
- Drift guard: `scripts/sync-core.sh --check`. Run it in CI and before PRs.
- tsconfig: paths for @orderbook/core|format, next/navigation shim, tests
  excluded from app typecheck.
- docs/: PRD, parity matrix, HL/LL architecture, backlog.

## 2. Hard rules (violating these reintroduces solved production bugs)

1. **NEVER hand-edit `src/core`, `src/format`, or
   `src/lib/hyperbridge/rpcTransport.ts`.** Fix in OFE, re-run sync-core.
   The drift check fails CI otherwise.
2. **Never render a raw number.** All display through
   `@orderbook/format`'s `formatDisplay` (String(1e-8) === "1e-8" bug class).
3. **A failed read is never an empty state.** Use the
   `loading | failed | empty | ready` resolution (see OFE
   apps/hestia/.../Orders/listState.ts - port it, with its tests).
4. **Never JSON.parse an engine reply.** `interpretUserActionResponse` owns
   that; the reply is an opaque string on the Rust backend.
5. **No testnet assumptions in code.** Endpoints, chain ids, state-machine
   ids, HFT addresses live ONLY in the env layer / bridge registry
   (ARCHITECTURE-LL §5). Mainnet cutover must be config-only.
6. **Tests accompany every functionality touched.** Extract decision logic
   into import-free .ts modules; keep components thin. Assert invariants,
   not just examples.
7. No Thea, no XCM, no parachain-era assets or copy. Hyperbridge only.
8. Keyed RPC URLs never in tracked files; free endpoints first in failover
   lists.

## 3. Work queue A - make it compile (52 errors, mechanical)

Full list: run tsc. Clusters, in order:
1. `src/core/constants/notifications.ts` (11) and hooks TS2345
   "string | { message }" (~10): OFE's notification payload type vs this
   snapshot's callers - reconcile against OFE's current signatures, do NOT
   fork core; if core is wrong, fix in OFE and resync.
2. `src/core/providers/user/connectWalletProvider/index.tsx` (9),
   `useOrderHistory`/`useTradeHistory` TS2339 on 'unknown': strict-mode
   fallout; add the narrow types, mirroring OFE where it compiles clean.
3. `src/lib/hyperbridge/ethereumToSubstrate.ts` (9) + `useHyperbridgeFees`
   (3): the QUOTE_ABI/readContract shape mismatches OFE already solved -
   compare with OFE's copies and align (these two files predate the sync;
   consider adding them to sync-core.sh's copy list instead of fixing).
4. TS2367 "pending" comparisons (7): react-query v5 renamed "loading" to
   "pending" - these disappear after `yarn install` restores v5; verify
   before editing.
5. Leftovers (TS2352/2769/2589): case-by-case; prefer the OFE solution.

## 4. Work queue B - scaffolding to build (specs in ARCHITECTURE-LL)

In dependency order:
1. ~~E0-S2 `wrangler.toml`~~ - dropped by AD-14. The deploy is `yarn build`
   plus `deploy/nginx.conf.example`; nothing to scaffold here.
2. E0-S3 test harness: jest for src/core+src/format (copy OFE's plain-JS
   jest.config pattern - a .ts config needs ts-node, known trap), vitest for
   src/lib+src/features; one `yarn test`.
3. E0-S4 `src/config/env.ts` + define-allowlist check + credential scan +
   hardcoded-network scan (grep for polkadex.ee hostnames outside config/).
4. E5-S1 `src/config/bridgeRegistry.ts` per ARCHITECTURE-LL §5, with
   validation + tests; replace `src/config/bridge.ts` single-route usage.
5. E4-S1/S2 `src/lib/balance/` selectors + hopOrchestrator (pure state
   machine; reuse OFE's computeCoverableShortfall/ceil8/totalFundingNeeded
   from the synced core - they are tested, import them, don't rewrite).
6. E3-S1 `src/lib/onboarding/` state machine (resumable; every resume path
   tested; localStorage persistence; chain-state re-inspection on load).
7. Market-config gate: `checkMarketConfig` from the synced core
   (packages/core/src/validations/marketConfig.ts in OFE) wired to warn on
   unusable pairs at app start.

## 5. Verification commands

- typecheck: `node node_modules/typescript/bin/tsc --noEmit`
- core sync:  `bash scripts/sync-core.sh --check`
- tests:      per harness from queue B item 2; suites in src/core and
  src/format must pass unmodified (they do in OFE: 69 + 25 as of today).
