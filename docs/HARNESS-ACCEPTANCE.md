# Test harness - acceptance

Written before the harness could be run: `vitest` is a new dependency and
installing over the sandbox mount times out. These are the checks that decide
whether E0-S3 is done, so that "it ran" is not mistaken for "it works".

Run `yarn install && yarn test`, then confirm each of these.

## 1. It runs the inherited suites

11 test files came across in the fork. All must be collected:

```
src/core/providers/public/settings/pruneStored.test.ts
src/core/utils/orderbookService/appsync/userActionResponse.test.ts
src/core/utils/orderbookService/appsync/writeError.test.ts
src/core/utils/orderbookService/appsync/pageEnvelope.test.ts
src/core/utils/orderbookService/appsync/knownMarkets.test.ts
src/core/validations/marketConfig.test.ts
src/core/hooks/matchTradingBalance.test.ts
src/core/helpers/apolloErrors.test.ts
src/format/display.test.ts
src/lib/hyperbridge/rpcTransport.test.ts
src/lib/hyperbridge/graphqlClientCompat.test.ts
```

Plus `src/config/envKeys.test.ts`, which has only ever run through a
workaround. If the count is 12 files, the harness sees everything.

## 2. It resolves modules the way the app does

`vitest.config.ts` extends `vite.config.ts` on purpose. Confirm a test
importing through `@orderbook/core` and one importing through `@/` both
resolve. A suite with its own resolver is how you get green tests over a broken
app.

## 3. It fails when it should - prove this before trusting it

Rule 10. Do all three:

- break an assertion in `marketConfig.test.ts`; confirm one failure, and that
  the exit code is non-zero
- introduce a type error in any `src/` file; confirm `yarn test` fails on the
  `tsc --noEmit` half, not just the vitest half
- delete every test file temporarily; confirm the run FAILS rather than
  reporting success over nothing (`passWithNoTests: false`)

Undo all three.

## 4. It is isolated between files

`setup.ts` clears storage before each test. Confirm `pruneStored.test.ts`
passes both on its own and in a full run. Order-dependent state is the flake
that only appears in CI.

## First run - 2026-08-07

12 files collected, 142 tests, **141 passed and 1 failed**. Both halves of that
are useful.

The pass count means the fork's premise held: the 11 inherited suites run
unmodified under vitest, and `envKeys.test.ts` ran in the harness rather than
through the type-stripper workaround.

The single failure was `graphqlClientCompat.test.ts` asserting that a captured
fetch URL equalled a string, when `fetch` had been handed a `URL` instance. The
test was imprecise, not the client: the request went to the right endpoint and
the file's other two cases passed. Fixed by normalising with `String()` rather
than relaxing the assertion to `toContain`, which would still pass with the
wrong host.

**That failure also discharges part of check 3 below.** The harness has now been
observed failing on a real red, with a correct file/line and a readable diff -
so it is not the kind of harness that reports success over nothing. The three
deliberate checks are still worth doing once, because each proves a different
failure path.

## Done means

`yarn test` is one command, green from a clean checkout, and has been seen to
fail for each of the three reasons above.
