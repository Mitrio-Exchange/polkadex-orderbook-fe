# Fork record

fork-point: cf154e031f301553c859faf0a9e5929365c1e0a9

**MM forked the data layer from OFE on 2026-08-07.**

- Upstream: `Polkadex/Orderbook-Frontend`, commit `cf154e03` (2026-08-07)
- Forked: `packages/core/src` to `src/core` (184 files),
  `packages/format/src` to `src/format` (4), and
  `apps/hestia/src/lib/hyperbridge` to `src/lib/hyperbridge` (15)
- Verified byte-identical at the moment of forking: 0 real differences across
  all three trees. A fork taken from a drifted tree bakes the drift in
  permanently and silently, so this was checked rather than assumed.

## What changed

`scripts/sync-core.sh` and its drift guard are **deleted**. `src/core`,
`src/format` and `src/lib/hyperbridge` are ordinary MM source files now. Edit
them, delete them, rewrite them.

`scripts/check-upstream.sh` replaces the guard. It is advisory, cannot fail a
build, and exists only for the overlap window. **Delete it when OFE is sunset.**

## The honest caveat

Forking does not shed technical debt. It sheds the upstream *relationship*.

All 203 files came across exactly as they were, including everything inherited
from the AppSync era: a directory still called `appsync` that talks to a Rust
GraphQL server, `MAINTENACE_MODE` misspelled in three places, `Thea`-era naming
in helpers, and a `next/navigation` shim for a framework MM does not use.

What the fork buys is *permission* to fix those, which the vendoring rule
previously forbade. The debt leaves when someone deletes it. There is a
starting list in `docs/INHERITED-DEBT.md`.

## The risk this creates, and how it is managed

Until the testnet programme ends, OFE remains the live lab where a
backend-contract change is likely to be **discovered first**. Before the fork
those fixes arrived mechanically; now they must be read and applied by hand.

That window is the whole risk of this decision, and it is real: a stale
vendored core is what had MM's order paths broken-while-looking-finished on
2026-08-06.

Managed by:

1. `scripts/check-upstream.sh`, run at the start of each sprint during the
   overlap - a prompt to look, not a gate.
2. The trading-loop test and its kill-test (Sprint 2), which catch a broken
   contract by behaviour rather than by diff. This is the more durable of the
   two, and it is the one that survives OFE's sunset.
