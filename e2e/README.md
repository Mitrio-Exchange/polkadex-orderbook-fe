# End-to-end tests

## Project browser policy

Use test-first development for all behaviour changes. Commit a failing test,
observe the failure, implement the change and verify the pass. Break the change
deliberately, confirm the test catches it and restore the change. Run the full
local unit and tooling suites, app and e2e typechecks, guards and build.
Keep local browser work targeted to the affected flows, including visual review.

From the repository root with Node 22 and the app dependencies installed:

```sh
npm ci --prefix e2e
node e2e/scripts/browser.mjs install
node e2e/scripts/browser.mjs layout "wallet menu stays on screen and closes with Escape at 320px and 200%"
```

Choose one of `layout`, `wallet-draft`, `ipfs` or `maintenance` and a specific
literal title phrase of at least two words. Leave out the spec filename. The runner selects the public fixture,
uses the locked Playwright CLI and clears inherited browser overrides for the
child process. Install once and repeat when the locked browser version changes.
On macOS use `~/Library/Caches/ms-playwright`. Never install or run browser
binaries in temporary directories. Temporary test reports and browser profiles
are distinct from the executable cache.

Full regression runs on GitHub-hosted Actions in the Layout workflow. Before
merging, verify all four suite steps and every expected check succeeded on the
exact PR head. A filtered, skipped, stale or incomplete run does not qualify.

### Accessibility

`ipfs/a11y.spec.ts` opens the main pages of the built app without a wallet, at
375 and 1280 px, and checks them with axe against WCAG 2.1 A and AA. Problems
that were there before are counted in `a11y-known.json`; one more fails. While
that file says `"recorded": false`, the run only reports and prints the list to
copy into it. After a fix, lower the number. axe finds only part of the
problems: keyboard use and clear words still need a person.

### Endpoint alerts

Keep Jamf and other endpoint protection enabled. Preserve relevant timestamps
with time zone, test titles, commit, executable path and installation source
privately. Ask Security through an approved internal channel to correlate the
specific rule and process tree with the test evidence and advise on the approved
workflow. Do not publish incident details, bypass monitoring or request a blanket
exclusion. Record any pending review privately.

## Separate venue qualification

The commands below require an authorised venue and accounts. They are separate
from offline regression and must not be used as a local browser smoke test.

Playwright drives the built app in headless Chromium against a running venue: its gateway, its chain and its market maker. Every signature is real. The page sees a wallet extension (`window.injectedWeb3["polkadot-js"]`) whose keys stay in the test process: extrinsics are signed against the chain's own registry and raw messages are wrapped in `<Bytes></Bytes>`, as an extension does. The app's own trading key is made by the app, in the page, and kept between specs in the browser storage the run saves.

The specs find controls by the words the screens show, read from the app's own copy decks through `lib/words.ts`, so a word the app renames is renamed in the suite too. A word no deck holds is written in the spec, from the page that shows it.

## Running

On a host that reaches the gateway and the node on loopback (the private testnet's host, or through its tunnel):

```bash
cp .env.example .env                       # the build and the tests read the same VENUE_* values
yarn install --frozen-lockfile && yarn build
yarn vite preview --host 127.0.0.1 --port 5191 --strictPort &
npm ci --prefix e2e
node e2e/scripts/browser.mjs install
cd e2e
E2E_RUN_DIR=$PWD/.run npx playwright test
node scripts/summary.mjs .run/results.json
```

`E2E_BASE_URL` (default `http://127.0.0.1:5191`), `E2E_RUN_DIR` (default `e2e/.run`) and `E2E_FUNDER` (default `//Alice`, a development chain's funded account) override the defaults; `E2E_GATEWAY_UPSTREAM`, `E2E_RPC_URL`, `E2E_GENESIS_HASH`, `E2E_ID` and `E2E_PALLET` override the env file's `VENUE_*` values. Set `VENUE_SPONSORED_REGISTRATION=true` in `.env` before the build to test sponsored registration.

The run writes `results.json`, an HTML report, each test's screenshots and page text, `diagnostics.jsonl` (console errors, uncaught errors and failed requests per test) and `state/` (the browser storage a later spec starts from) under the run directory. Specs run in order on one worker: they share the chain and build on each other.

## Accounts

Development paths only, funded from `E2E_FUNDER` on first use: `//Fe1` sets up its device paying from its wallet, `//Fe2` through the sponsor, `//Fe3` is registered by script with the key `//Fe3//trade` placed in the browser, `//Fe4` is registered with a key no browser holds, and `//Fe5` sets up its device once while the spec counts what the page submits to the node. A setup spec runs once per account: later runs use the stored key.

## What each spec covers

| Spec | Flows |
|---|---|
| `00-accounts` | the gateway and chain answer; funding; scripted onboarding |
| `10-onboarding` | connect, a key held in another browser, device setup paid by the wallet and by the sponsor, a reload |
| `20-funds` | funding to trading for the quote coin and the native coin |
| `30-trading` | markets, the book, a resting limit and its cancel, cancel all, a market buy, a crossing limit, the account's lists |
| `40-errors` | lot and tick, insufficient funds, the key's per-trade limit, 429, 503 and 409 with their reason names, a declined signature |
| `50-order-options` | post-only resting and refused, immediate-or-cancel, fill-or-kill, an expiry carried by the request and the resting order |
| `60-streams` | two tabs of one account, a dropped stream, a stream silent for 45 seconds |
| `70-readiness` | every route signed out and in, at desktop and phone width |
| `75-layout` | signed out: the view toggle's two words apart, the toggle and the connect button on screen at 390 px with text at 100%, 150% and 200%, no route scrolling sideways, and the top bar and the trade header on one row at desktop width, and it runs alone with `--no-deps` |
| `80-withdraw` | trading to funding, paid with no claim by the user, every status shown on the way |

## Scheduled release-testnet qualification

The Release testnet journey workflow has a daily 06:17 UTC trigger. The job stays disabled until the operator sets the repository variable `Q1_RELEASE_CONFIRMED=true` for a verified deployment. Operators can also dispatch it on the default branch. It targets a deployed app and a dedicated, resettable venue testnet reachable from a GitHub runner. The suite funds development accounts, registers devices, trades and withdraws. Restore the testnet fixture before each run, including the funded development funder, sponsor and populated market used by the specs.

Set public variables in the GitHub environment `qualification-testnet`. Use credential-free URLs. Set `Q1_APP_ORIGIN`, `Q1_RPC` (WebSocket), `Q1_GATEWAY`, `Q1_GENESIS`, `Q1_RUNTIME_SPEC`, `Q1_VENUE_ID`, `Q1_PALLET`, `Q1_DEPLOYED_COMMIT` (full SHA) and `Q1_API_VERSION`. Also supply the deployed artifact CID in `Q1_DEPLOYED_CID` and the public testnet indexer in `Q1_INDEXER_URL`. Set `Q1_DISPOSABLE_TESTNET_READY=true` when the operator has prepared the target for scheduled writes. Clear it to stop further writes.

Use the Actions run link and named test outcomes as evidence on #88. The app commit and API version are operator-supplied. Check them against the deployment record. Pair each FC row with its actual wallet, browser, node and result. Record skipped, failed or uncovered journeys as open. The summary rejects partial runs, including those skipped due to reused account state.


### Current target decision

Stage VenueSettlement on Polkadex Soak Testnet 3 under X1. The CTO's 9 December 06:04 UTC read found no venue pallet there. Keep the historical private-chain genesis in the development example. Before enabling the job, re-read genesis and metadata after the runtime upgrade, verify the gateway and indexer against that chain, confirm the deployed app revision and CID, and exercise account provisioning on the designated deployment. The workflow records operator-supplied artifact and API identities.

Until then, use the loopback procedure above on the venue host or an approved tunnel. Record the time, harness commit, endpoints, observed chain/runtime, account setup and per-case outcome under **Provisional loopback**. Record an unreachable venue as blocked. The CTO tracks deployment in Mitrio-Exchange/polkadex-cto#46 and hostname recovery in Mitrio-Exchange/polkadex-cto#47.


### Verified public chain baseline, December 9, 2026

The designated public chain is Polkadex Soak Testnet 3. The RPC is `wss://polkadex-testnet.polkadex.ee`. The operator supplied [the faucet](https://polkadex-testnet.polkadex.ee/faucet/v1). The qualification check used only read-only RPC calls.

| Observation | Value |
| --- | --- |
| Genesis | `0xc8e4ae0edf9fb6ce7432ea680038880d10ed34723e86f3982b1c6be911e35880` |
| Finalized block inspected | 363132, `0xcd83bf00c40064a889c0525534414d4f11cece83d727378d12f4f1959554dee7` |
| Node | `7.0.0-a7d03f810e5` |
| Runtime | `node`, spec 394, transaction version 3, 22 runtime APIs |
| Venue readiness at that block | 48 pallets. VenueSettlement absent. Journey preflight refused the connection before funding or onboarding. |

After X1, repeat the finalized metadata read and verify the configured pallet's venue ID against the operator's deployment record. The runtime API count describes the chain. The HTTP gateway API version must come from the venue deployment. Keep the loopback development configuration for provisional runs.
