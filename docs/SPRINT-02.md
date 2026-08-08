# Sprint 2

**Opened 2026-08-07,** immediately on closing Sprint 1. Carries Sprint 1's
spillover and finishes backlog phase S0.

## Goal

> MM places a real order on the Polkadex testnet, every claim about it is
> defended by a test that runs in one command, and the whole thing deploys.

Sprint 1 made the instrument trustworthy. Sprint 2 uses it, and leaves behind a
harness so the next sprint's changes are cheap to verify rather than expensive
to re-check by hand.

## Scope, in dependency order

### 1. Test harness (E0-S3) - do this first

Everything Sprint 1 verified was verified by hand or under node's type
stripper. That was defensible for one sprint and is not a habit.

- jest for `src/core` + `src/format`, running the vendored suites **unmodified**
  (they pass in OFE: they must pass here or the vendoring is wrong)
- vitest for `src/lib` + `src/features` + `src/config`
- `yarn test` runs both plus `tsc --noEmit`

*Done when:* one command, green on a clean checkout, and `envKeys.test.ts` runs
in it rather than through the workaround.

*Trap, already paid for once:* a `jest.config.ts` needs `ts-node`. Use the
plain-JS config OFE uses.

### 2. The remaining build guards (E0-S4)

Sprint 1 delivered the env module and the required-key gate. Still missing:

- credential-shaped-string scan, **distinguishing tracked from
  untracked-unignored** - OFE's version conflated them and told the operator to
  rotate a key that had never left the machine
- hardcoded-network scan: any `polkadex.ee` hostname outside `src/config/`
- both guards, plus `sync-core.sh --check` and `check-brand.sh`, wired into CI

*Done when:* each guard is proven by planting a violation and watching it fail.
A guard nobody has seen fail is a guard nobody should trust.

### 3. Deploy (E0-S2)

wrangler config, SPA fallback for deep links, asset caching. `vite build`
currently dies on rollup's native binary; confirm whether that survives a local
install before treating it as a real problem.

*Done when:* `yarn deploy` publishes and a deep link loads.

### 4. The loop (E1-S4) - the point of the sprint

Connect, see balances, place a limit order on a known-good pair, see it in open
orders, cancel it. Zero console errors.

**The kill-test is the real acceptance criterion.** Point the app at a dead
backend URL and confirm every list says "could not load" rather than rendering
as empty. A green loop against a healthy backend proves almost nothing; this is
what proves rule 3 holds. Port OFE's `listState` resolution with its tests.

Use the known-good pairs - 4-6, 5-6, 3-PDEX, PDEX-2. Five of ten testnet pairs
are misconfigured chain-side and are not MM's bug.

### 5. Sentry and doc hygiene (E0-S5, E0-S6)

Its own project or at minimum its own environment, per AD-12 - a shared DSN
merges MM and OFE issues and destroys attribution. Carry over OFE's
`ignoreErrors` noise filter. Then rewrite the three root documents that still
describe DexiFi and Polkadex Nova.

## Out of scope

The bridge registry, onboarding, auto-funding and the chart. Sprint 3 owns the
UX bets, and it should start from a codebase where a regression announces
itself.

## Needs Ajeesh, not me

1. **Push to a private remote.** Six commits exist only on this disk, in a repo
   that has already lost its `.git` once.
2. **Register MM's origin** on the EXISTING Reown project's allowed domains and
   on the EXISTING Google key's referrer list (AD-12). Decided 2026-08-07: same
   project id, same keys, no second project. Both edits are free; skipping them
   is what breaks, not the sharing. Not blocking development; blocking any
   working deployment.
3. **Decide the Sentry split** - separate project, or shared DSN with a distinct
   `SENTRY_ENVIRONMENT`. Still open.

## Risks

**The harness may not be quick.** MM is Vite/vitest while the vendored suites
are jest, so two runners have to coexist. The alternative - porting the vendored
tests to vitest - is worse: it would edit the vendored tree, which rule 1
forbids, and the tests would stop being a check that the copy is faithful.

**The loop depends on a shared lab.** OFE deploys against the same testnet
backend continuously, so a red loop is not automatically an MM defect.
