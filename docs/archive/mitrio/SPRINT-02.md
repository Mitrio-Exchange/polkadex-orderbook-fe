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

### 1. Test harness (E0-S3) - DONE 2026-08-07

Everything Sprint 1 verified was verified by hand or under node's type
stripper. That was defensible for one sprint and is not a habit.

- **vitest only.** The fork made the 11 inherited test files MM's own, so the
  two-runner problem is gone. They use `describe/it/expect`, which vitest
  provides under `globals: true`.
- jsdom environment for anything touching the DOM; node environment elsewhere
- `yarn test` runs vitest plus `tsc --noEmit`

**Result: 12 files, 142 tests, all green.** The fork's premise held - the 11
inherited suites run unmodified, and `envKeys.test.ts` runs in the harness
rather than through the node type-stripper workaround. It has also been seen to
fail, on a real red with the right file and line, which is the half that
matters.

### 2. The remaining build guards (E0-S4) - DONE 2026-08-07

Sprint 1 delivered the env module and the required-key gate. Still missing:

- credential-shaped-string scan, **distinguishing tracked from
  untracked-unignored** - OFE's version conflated them and told the operator to
  rotate a key that had never left the machine
- hardcoded-network scan: any `polkadex.ee` hostname outside `src/config/`
- both guards, plus `sync-core.sh --check` and `check-brand.sh`, wired into CI

**Done, and each proven by planting a violation:**

- `check-secrets.sh` - separate verdicts for tracked (rotate) and untracked
  (move it, nothing leaked). Verified both paths, including that the tracked
  case says ROTATE and does not say "nothing has leaked".
- `check-hardcoded-network.sh` - verified it catches a hostname added to a
  component, and that an allowlist entry for one file does NOT excuse the same
  URL in another.
- `preflight.sh` runs all of it in one command, guards first because a leaked
  key costs more than a slow build.
- CI wired. `check-upstream.sh` is deliberately NOT in the gate: it is advisory
  by design, and gating on it would restore the coupling the fork removed.

Two things fixed on the way: `subscan.ts` and `indexer.ts` each hardcoded a
hostname at the call site - one of them a `polkadex.ee` fallback - which is
precisely the cutover hazard rule 6 exists for. Both now read from config.

### 3. Deploy to a VPS (E0-S2, revised 2026-08-07)

Cloudflare Workers is off for now; Ajeesh prefers a VPS. That simplifies this
story rather than complicating it: MM is a static SPA, so the deliverable is a
build artefact plus nginx, not a runtime.

- `vite build` produces `dist/`; ship that, nothing else
- nginx serves it with a **SPA fallback** (`try_files $uri /index.html`). Without
  it every deep link 404s on refresh, which is the single most common way an
  SPA looks broken on a VPS
- long cache on hashed assets, **no-cache on `index.html`** - otherwise a
  deploy lands and returning users keep the old shell
- gzip/brotli on
- TLS via the existing certbot setup

*Reuse, do not reinvent:* OFE already deploys to a VPS. `scripts/sync-env.sh`
handles env-file completeness with a blank-never-overwrites-set rule, and
`build-release.sh` has the preflight pattern (prettier, eslint, tsc, credential
scan). Port them, do not write new ones.

*Note the Workers assumption that has to go:* `wrangler.jsonc` is now dead
weight, and AD-7's fallback plan for share-card metadata assumed an edge worker
could rewrite the HTML head. On a VPS that becomes an nginx/SSR question
instead - see AD-14.

*Done when:* one command builds and deploys, a deep link loads after a hard
refresh, and a second deploy is visible without a cache clear.

### 4. The loop (E1-S4) - the point of the sprint

Connect, see balances, place a limit order on a known-good pair, see it in open
orders, cancel it. Zero console errors.

**The kill-test is the real acceptance criterion.** Point the app at a dead
backend URL and confirm every list says "could not load" rather than rendering
as empty. A green loop against a healthy backend proves almost nothing; this is
what proves rule 3 holds.

**The machinery for it is now in place (2026-08-07).** `src/lib/lists/listState.ts`
holds the rule - failure checked BEFORE emptiness - and `ListState` renders it.
All six lists go through it: open orders (both screens), order history, trade
history, deposits, withdrawals.

Three hooks had to start reporting failure at all. `useOrderHistory` and
`useTradeHistory` exposed only an error MESSAGE, so a caller had to know that
`""` meant success; `useTransactions` exposed nothing, so a dead backend
rendered as "No deposits" - a claim about the user's account made from no
information. Deposits and withdrawals report separately, so a withdrawals
failure cannot blank the deposits tab.

**What is left is the run itself:** point `GRAPHQL_URL` at a dead host and
confirm all six say "Could not load" rather than their empty text.

Use the known-good pairs - 4-6, 5-6, 3-PDEX, PDEX-2. Five of ten testnet pairs
are misconfigured chain-side and are not MM's bug.

### 5. The two scheduled debt items (E10-S1, E10-S2) - BOTH DONE 2026-08-07

Both are in this sprint because they compound. Everything else in
`docs/INHERITED-DEBT.md` is paid on contact, not scheduled.

**E10-S2 first** - rename `appsync/` to `engine/`. Fifteen files, mechanical,
and it must land before anyone writes a new module into a directory named after
a retired AWS service.

**E10-S1 next** - lift the 18 `process.env` reads out of `src/core`. Core takes
an injected config object at startup instead. This has to precede the bridge
registry, which will otherwise add a pile of new keys that then have to be
undone. It also removes the rebuild-not-restart trap.

### 6. Sentry and doc hygiene (E0-S5, E0-S6)

Its own project or at minimum its own environment, per AD-12 - a shared DSN
merges MM and OFE issues and destroys attribution. Carry over OFE's
`ignoreErrors` noise filter. **Doc hygiene DONE 2026-08-07:** `README` and
`GETTING_STARTED` rewritten for MM, `CLOUDFLARE_DEPLOY` deleted as obsolete
under AD-14, and the design assets renamed. History in DECISIONS, the brand
guard's pattern and the rules doc deliberately keeps the old name - a guard
that forgets what it is looking for stops looking.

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

**The harness got simpler, not harder.** This risk assumed two runners had to
coexist because the vendored suites were jest and untouchable. The fork removes
that: the 11 inherited test files are MM's own now, so there is ONE runner
(vitest) and no jest at all. They are written against `describe/it/expect`,
which vitest provides under `globals: true`, so most should run unmodified.

**The real risk moved upstream.** Nothing now carries an OFE backend fix into
MM automatically, and OFE is the live lab until the testnet programme ends.
`check-upstream.sh` is a prompt to look; the loop test is the actual
protection.

**The loop depends on a shared lab.** OFE deploys against the same testnet
backend continuously, so a red loop is not automatically an MM defect.


---

# Sprint 2 close - 2026-08-07

**Goal was: MM places a real order on testnet, every claim defended by one
command, and it deploys. Closes MOSTLY MET.**

## Met

| Story | Evidence |
|-------|----------|
| E0-S3 harness | 16 files, 186 tests, one command. Seen to fail on a real red. |
| E0-S4 guards | Four guards, each proven by planting a violation, wired into CI and `yarn preflight`. |
| E10-S2 | `appsync/` is `engine/`, identifiers included. |
| E10-S1 | 21 `process.env` reads out of core; a guard stops them returning. |
| E10-S0 (unplanned) | A `@ts-nocheck` on the most-called module in the data layer, hiding a live rule-3 violation. |
| E0-S5/S6 | Sentry on MM's own project with `dataCollection` off; docs rewritten, `CLOUDFLARE_DEPLOY` deleted. |
| E11 (unplanned) | The walk-through: logic, storage, card, wired to chain state. |
| AD-15 (unplanned) | Landing page dropped; `/` is the product. |

## Not met

- **E1-S4 the loop and its kill-test.** Carried to Sprint 3, where cancel makes
  it a round trip rather than a one-way street.
- **E0-S2 the VPS deploy.** nginx config written, never run.

## What this sprint taught

**Two defects I shipped and caught the same day**, both found by running the
thing rather than reading it. The empty-config bug rendered the whole shell over
no data and looked like a backend outage; the stale count assertion failed for
arithmetic reasons while the property it guarded still held. Both are now
guarded by tests that assert intent rather than totals.

**The sandbox cannot run vitest** - `node_modules` carries the macOS rollup
binary. Everything verified here under node's type stripper needs a real
`yarn test` before it counts, and twice this sprint that gap is exactly where a
defect got through.

**Parity was remembered rather than measured.** The re-measurement at the end of
this sprint found MM can place an order and cannot cancel one. That should have
been known on day one, and the reason it was not is that `PARITY-MATRIX.md` was
written from a reading of the code rather than from a list of what a user can
do.
