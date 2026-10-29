# Inherited debt

Forking did not remove any of this. It removed the rule that forbade fixing it.

Measured on the forked trees at the fork point (OFE `cf154e03`, 2026-08-07), so
these are counts rather than impressions. Ordered by what they cost, not by how
annoying they are.

## 0. Compiler exemptions - FOUND AND FIXED 2026-08-07

`src/core/utils/orderbookService/engine/helpers.ts` carried `// @ts-nocheck`.
That is a blanket exemption on the single most-called module in the data layer:
every read and every write goes through `sendEngineQuery`.

It was found by rule 10, not by reading. A planted type error in that file was
NOT caught by `tsc`, which is the entire argument for proving a harness instead
of trusting it. "0 errors" had been true and incomplete all day.

It hid five things: two circular-inference `TS7022`s (the usual shape - the
comment was added to get past something small and outlived its reason), and
three null-safety errors in `fetchListFromEngine`, which read
`res.data[key]?.items` and returned `undefined` when the field was null. The
caller renders that as an empty list. **That is rule 3 - a failed read is never
an empty state - and it was live.** It now goes through `readGqlPage`, the
module built to raise the server's own error instead.

**Still outstanding: 9 `@ts-ignore` comments.** Each is a smaller version of the
same bet. Remove on contact; never add one.

## 1. `process.env` inside `src/core` - DONE 2026-08-07

21 reads, across only three files: `config/index.ts` (17), `config/graphql.ts`
(3), `constants/index.ts` (1). Far more tractable than the count suggested.

Core now reads `src/core/config/runtime.ts`, a store the entry file fills once
at startup. `scripts/check-core-purity.sh` stops it drifting back one read at a
time, which is how it arrived.

Two details that carried the design:

- **`defaultConfig`'s environment fields are getters.** They were plain
  properties evaluated at MODULE SCOPE, so they resolved during the import graph
  - before the app could configure anything. A getter defers the read to the
  moment of use, which is what makes injection possible without threading a
  parameter through hundreds of call sites.
- **One define namespace.** Core keys were emitted as `process.env.X` and app
  keys as `import.meta.env.VITE_X`. Now everything is `VITE_`, because the store
  is fed from `VITE_` - had that stayed split, every core key would have
  resolved empty at runtime while the build stayed green. There is a test
  asserting exactly that.

What it buys: a configuration change now takes effect on RESTART rather than
requiring a rebuild, and adding a key no longer means remembering a matching
Vite define.

## 2. `appsync/` - 15 files named after a service we do not use

`src/core/utils/orderbookService/appsync/` talks to a Rust GraphQL server. AWS
AppSync was retired months ago. The name is not cosmetic: it is why a
`JSON.parse` on an engine reply looked reasonable to whoever wrote it, and that
produced a live defect where successful orders reported as failures.

**Fix:** rename to `engine/`. Purely mechanical now that the vendoring rule is
gone.

**Size:** S.

## 3. Six files over 400 lines

Rewrite candidates, not reformat candidates. The tested modules that have
actually caught defects are all small, pure and import-free - that is why they
were testable. The large files are where the untested logic hides.

**Fix:** extract decision logic as those modules get touched. Do not schedule a
big-bang refactor; do refuse to add to them.

**Size:** L, and best paid incrementally.

## 4. `next/navigation` shim - 2 files

Core imports a Next.js router in an app that has no Next.js. The shim works,
and it is a tell: this code still assumes it lives in the app it came from.

**Fix:** have core take navigation as a callback, or use react-router directly.
Delete `src/shims/`.

**Size:** S.

## 5. `MAINTENACE_MODE` and `UNDER_MAINTENACE` - misspelled, 2 files

Trivial, but it propagates: it is in the env file, the allowlist and the code,
and every new reader has to learn the typo.

**Fix:** rename with a fallback for one release, then drop the fallback.

**Size:** S. Good first task for someone new.

## 6. 35 `: any` annotations in the forked trees

Each one is a place the compiler was asked to stop looking. The `declare module`
episode is the cautionary tale: blanket `any` over core hid a real defect where
a double-click sent a second order.

**Fix:** as each file is touched. Never add one.

**Size:** M, incremental.

---

## How to use this list

Do not schedule a debt sprint. Every item above is cheapest when paid while
already inside the file for another reason, and a dedicated refactor sprint
produces the largest untested diff in the project's history.

Two exceptions worth scheduling deliberately, both because they get more
expensive with every week of new code written against them: **item 1** (before
the bridge registry) and **item 2** (before anyone writes new modules into a
directory named after the wrong backend).


## Fee-token payment is wired and off

**Found 2026-08-08, while turning on `noUnusedLocals`.** Six identical unused
locals in `writeStrategy.ts` turned out to be a whole feature that is connected
end to end and disconnected at the final line.

`tokenFeeId` is threaded through every write path in the data layer - deposit,
withdraw, transfer, add-proxy, remove-proxy. Each strategy turns it into an
`assetId` option, and then:

```ts
const assetId =
  tokenFeeId && tokenFeeId !== "PDEX" ? { assetId: tokenFeeId } : {};
...
const signedExt = await ext.signAsync(account.address, {
  signer: account.signer,
  // assetId,        <- commented out, in all six
});
```

So every extrinsic pays its fee in PDEX no matter what is passed in.

**One exception.** `signAndSendExtrinsic` takes a sixth `asset` argument and
does apply it, and exactly one caller supplies it: `claimWithdraw` in
`withdrawsProvider`. That path can pay a fee in a non-native asset. Nothing
else can.

**And nothing in MM ever sets `tokenFeeId` anyway.** There is no fee-token
chooser in the UI, so even the live path always receives `undefined`.

### Why this matters more than a dead local

It changes what we can claim about the gas deadlock (D-7). The evidence for
`pallet-asset-tx-payment` being available was "there is a `payWithAnotherFee`
flag in the data layer" - and that is weaker than it sounded. Someone wired
this up, reached the point of signing, and commented the option out at all six
sites. That is the shape of something that was tried and rejected by the chain,
not something nobody got round to.

It is still only circumstantial: a commented line has no commit message
attached to it here. But we should ask Tejas rather than assume the flag proves
the pallet is live, and we should not design the auto-swap (E12-S16) on the
assumption that it is.

**Do not delete the plumbing.** If Q1 comes back yes, uncommenting six lines is
the entire implementation.


### Correction, 2026-08-14: the fee plumbing is probably not refused, just stale

The entry above concluded that six commented-out `assetId` lines were "the shape
of something that was tried and rejected by the chain". That reading now looks
wrong, and the correction matters because it moves a launch gate.

`src/core/providers/public/nativeApi/statics.ts` registers:

```
assetId: "Option<FrameSupportTokensFungibleUnionOfNativeOrWithId>"
```

`NativeOrWithId` belongs to `pallet-asset-conversion-tx-payment`. The older
`pallet-asset-tx-payment` takes a bare asset id. So our own data layer is already
configured for the conversion pallet - which corroborates a reading of the
mainnet runtime (`FUNDS-UX-PROPOSAL.md` section 0.3) that the old pallet was
removed and replaced by the conversion-based one.

And the commented-out sites pass `{ assetId: tokenFeeId }` with `tokenFeeId` a
plain string, which cannot encode into that union.

So: the frontend speaks the old pallet's argument shape against a runtime that
now expects the new one. Someone hit an encoding failure and commented it out,
which is a very different thing from the chain declining non-native fees.

**What this changes.** E12-S16, the auto-swap, is a LAUNCH GATE blocked on D-7,
and D-7 assumes fees must be paid in PDEX. If a USDT/PDEX conversion pool exists
on mainnet, the gate dissolves: a user bridging USDT pays their fee in USDT and
never needs PDEX. That is worth confirming before any of the seeding work is
designed - see Q1a and Q1b in `QUESTIONS-FOR-TEJAS.md`.

**Still do not delete the plumbing.** The conclusion has changed; the advice has
not. If Q1 comes back yes, fixing the argument shape and uncommenting six lines
is the whole implementation.
