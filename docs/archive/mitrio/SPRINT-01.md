# Sprint 1

**Started 2026-08-07.** Delivers backlog phase S0 (epics E0 and E1).
Note the naming clash: BACKLOG.md's S0-S3 are release phases, not sprints.

## Goal

> A developer can clone MM, install, typecheck, test, build and deploy it, and
> the running app completes the full trading loop against the Polkadex testnet
> with real data and honest error states.

Nothing in this sprint is user-visible polish. Sprint 1 buys the right to
build the UX in Sprint 2 without every result being unreliable.

## Why this is the right first sprint

The app currently cannot be trusted to tell us anything. `node_modules` is a
stale snapshot in which `@aksumite/*` is absent and react-query resolves to
4.44.0 against a `^5` manifest, so every typecheck and test result on record
is fiction. Until that is fixed, any feature work is being validated by a
broken instrument.

## In scope

### E0 - foundations

| Story | Deliverable | Done when |
|-------|-------------|-----------|
| E0-S1 | Version control | **Done 2026-08-07.** `main`, initial commit + brand layer. Remote still needed: private repo, pushed. |
| E0-S2 | Deploy target | `yarn deploy` publishes to a workers.dev URL and the SPA fallback serves deep links. |
| E0-S3 | Test harness | One `yarn test` runs jest (core/format) + vitest (lib/features) + `tsc`, all green on a clean checkout. Plain-JS jest config: a `.ts` config needs ts-node, a known trap. |
| E0-S4 | Env module + build guards | Build fails on an undeclared env key, on a planted credential-shaped string, and on a hostname hardcoded outside `config/`. Each guard self-tested by planting a violation. |
| E0-S5 | Sentry | Separate `mm-dev` / `mm-staging` environments, with OFE's `ignoreErrors` noise filter carried over. |
| E0-S6 | Doc hygiene | Root `README.md`, `GETTING_STARTED.md`, `CLOUDFLARE_DEPLOY.md` rewritten for MM, or deleted if `docs/` supersedes them. |

### E1 - core re-sync completion

| Story | Deliverable | Done when |
|-------|-------------|-----------|
| E1-S2a | Dependencies real | `yarn install` clean; `@aksumite/*` present; react-query resolves 5.x. Recorded, not assumed. |
| E1-S2b | Amplify removed | No `Amplify.configure`, no `aws-exports`, no `aws-amplify` dependency. The synced core does not use it and the swallowing `try/catch` hid that. |
| E1-S2c | Typecheck clean | `tsc --noEmit` reports 0 errors. Fixes go in OFE and re-sync where the fault is in core; never fork core. |
| E1-S2d | Vendored suites pass | The synced core and format suites pass unmodified inside MM, as they do in OFE. |
| E1-S3 | rpcTransport wired | MM's bridge lib uses the ported transport and its tests; free endpoints first in the failover list. |
| E1-S4 | The loop works | Connect, see balances, place a limit order on a known-good pair, see it in open orders, cancel it. Zero console errors in `vite dev`. |

### The kill-test (E1-S4's real acceptance criterion)

Point the app at a dead backend URL and confirm every list says "could not
load" rather than rendering as empty. A green loop against a healthy backend
proves almost nothing; this is the test that proves rule 3 holds.

## Explicitly out of scope

The UX rewrite, the bridge registry (E5), the onboarding state machine (E3),
auto-funding (E4), and the chart (E2-S1). All of them are better work once the
instrument is trustworthy, and three of them are blocked on chain-side answers
anyway.

## Sequence

1. Install and record the true typecheck baseline. Everything downstream is
   measured against this number, so it is taken once, honestly.
2. Remove Amplify. Smallest change with the largest reduction in confusion.
3. Test harness, so that from here on every fix is defended by a test.
4. Typecheck queue, in the five clusters from SCAFFOLDING section 3.
5. Build guards, then wrangler, then the loop and its kill-test.
6. Doc hygiene last, once the commands in them are true.

## Risks

**The typecheck queue is larger than 52.** The recorded count came from a
broken install. If it lands materially higher, cluster 3 (the QUOTE_ABI
mismatches) is the candidate to defer by adding those two files to
`sync-core.sh` instead of fixing them by hand.

**The testnet backend is a shared lab.** OFE is actively deployed against it.
A backend change lands in MM without warning, so a red loop is not
automatically an MM defect.

**Five of ten testnet trading pairs are misconfigured chain-side.** Use the
known-good ones: 4-6, 5-6, 3-PDEX, PDEX-2.

## Not blocking this sprint

The mainnet runtime upgrade, whether `pallet_hyperbridge` stays commented out,
and the `MaxConsumers` ceiling. All three block Sprint 3 or later. They are
tracked so they do not surprise us, not because they gate this work.

## Exit review

Sprint 1 is done when a fresh clone on a machine that has never seen this
project reaches a working trading loop using only the commands in the rewritten
`GETTING_STARTED.md`. If a step is missing from the doc, the sprint is not
finished, because the next person pays for it.

---

# Sprint 1 close - 2026-08-07

**Goal was instrument reliability. That part is met. The loop is not proven, so
the sprint closes PARTIALLY MET rather than met.**

## Shipped

| Story | Status | Evidence |
|-------|--------|----------|
| E0-S1 | Local only | `main`, 6 commits. Remote still missing - needs Ajeesh. |
| E0-S4 | Partial | Env module + allowlist + required-key gate done and tested. Credential and hardcoded-network scans not yet written. |
| E1-S2a | Done | react-query resolves 5.101.4, `@aksumite/*` present. |
| E1-S2b | Done | No Amplify anywhere: boot path, `aws-exports` and three dependencies removed. |
| E1-S2c | **Done** | `tsc --noEmit` reports **0 errors**, down from a true baseline of 32 (the recorded 85 was measured on a broken install). |
| E1-S3 | Done, wider than planned | The whole hyperbridge lib is vendored, not just `rpcTransport`. |

Unplanned but taken, because each was blocking something or actively lying:

- **The brand layer.** `src/config/brand.ts` plus a guard, so the next rename is
  one file. Requested mid-sprint.
- **The drift guard was blind** and had been reporting all ~180 vendored files
  as drifted, which hid the two files that actually mattered.
- **Four documents** the project did not have: index, engineering rules, this
  sprint plan, and the decision log.

## Spillover to Sprint 2

Nothing here was attempted and failed. These were sequenced behind the
typecheck and the typecheck took the sprint.

- E0-S2 wrangler config. `vite build` currently dies on rollup's native binary,
  which is an environment problem rather than a code one and needs a local run
  to confirm.
- E0-S3 test harness. **The largest debt.** Everything verified this sprint was
  verified by hand or under node's type stripper. Until `yarn test` exists,
  rule 9 is aspirational.
- E0-S5 Sentry, E0-S6 doc hygiene (root `README`, `GETTING_STARTED` and
  `CLOUDFLARE_DEPLOY` still describe DexiFi and Polkadex Nova). **Both docs
  rewritten and the Cloudflare one deleted on 2026-08-07, in Sprint 2.**
- E1-S2d vendored suites passing inside MM - blocked on the harness.
- E1-S4 the loop and its kill-test.

## What this sprint actually taught us

**Three of the four typecheck clusters were self-inflicted, not inherited.**
The ambient `declare module` block, `strict: false`, and hand-written copies of
files OFE already owned. Each was added to make something easier in the short
run, and each cost more than it saved. The `declare module` block is the sharpest
example: it silenced the compiler about a real defect where a double-click sent
a second order.

**Turning strict ON reduced the error count.** Worth remembering the next time a
setting looks like it is only there to make life harder.

**The 85-error figure was fiction and nobody had checked.** It came from a
`node_modules` where react-query was two major versions behind the manifest.
AD-9 was right: instrument first.
