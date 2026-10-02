# Mitra Markets - Backlog

v0.1 · 2026-08-06 · Epics → user stories → tasks. Sized S/M/L (≈ half-day /
day / multi-day). AC = acceptance criteria. Standing rule applies everywhere:
**tests accompany every functionality touched.**

Release mapping (stealth phases, PRD §8): E0-E2 → S0 · E3-E6 → S1 ·
E7-E8 → S2 · E9 → S3 launch. No public testnet; the OFE testnet backend is
the integration lab throughout.

---

## E0 - Repo & delivery foundations
*As a developer I can build, test, and deploy MM reproducibly.*

- **E0-S1** Re-initialise git (rename detached it), first commit of current
  tree, push to renamed remote. - S
  AC: `git log` works; remote matches the renamed repo.
- **E0-S2** ~~Recreate `wrangler.toml`~~ **DROPPED 2026-08-07 by AD-14.** MM
  deploys to a VPS, so the Workers config, the `deploy` script and `cf:dev` are
  all gone. The two behaviours this story existed to guarantee did not go with
  them - they moved to `deploy/nginx.conf.example` (SPA fallback, and the
  `index.html` no-store / hashed-asset immutable split). Do not resurrect this
  as written; a second deploy path is the thing AD-14 was avoiding.
- **E0-S3** Test harness: jest (core/format) + vitest (lib/features) + `tsc`
  in one `yarn test`; CI script. - M
  AC: all three run green locally on a clean checkout.
- **E0-S4** Env module + define-allowlist check + credential-string scan in
  build; reference file `../mitra-markets.env.testnet` created. - M
  AC: build fails on undeclared env key; fails on planted key-shaped string
  (self-test like OFE's).
- **E0-S5** Sentry wiring, env `mm-dev`/`mm-staging` separated. - S

## E1 - Core re-sync (Phase 0 - blocks everything trading-shaped)
*As a user my orders and balances reflect the real backend.*

- **E1-S1** `scripts/sync-core.sh` + `core-patches/` + drift guard
  (`check-core-drift.sh`). - M
  AC: script re-vendors OFE core+format; drift guard fails on a planted edit;
  patch allowlist documented.
- **E1-S2** Execute the sync; remove Amplify deps; fix compile fallout under
  React 18/Vite. - L
  AC: `tsc` clean; synced core test suites (53 + 25) pass inside MM.
- **E1-S3** Port `rpcTransport` (+tests) and bridge fee flags; wire MM's
  bridge lib to them. - S
- **E1-S4** Smoke the loop on testnet, known-good pairs: connect → see
  balances → place limit order (PDEX-2) → appears in open orders →
  cancel. - M
  AC: the full loop works in `vite dev` with zero console errors; failed read
  shows "couldn't load", not empty (kill-test by pointing at a dead URL).

  **Walkthrough written: `docs/E1-S4-WALKTHROUGH.md`.** Still NOT DONE - it has
  never been run. It now also covers the two round trips that have never
  completed in this app at all: the quoted transfer fee (E17-S13) and
  withdraw-and-claim (E5-S6), both written 2026-09-15 and verified only against
  pure modules. This is the gate on inviting anyone to Varuna.

## E2 - Trading surface parity
*As a P3/P2 user the Pro terminal is complete; as any user data is live.*

- **E2-S1** Chart on the UDF datafeed gateway (poll scaling + 429 backoff
  from OFE GraphV2; lightweight-charts stays). - L
- **E2-S2** Orderbook + recent trades live via subscriptions; seqNum ordering
  respected. - M
- **E2-S3** Open orders / order history / trade history with
  `empty|disconnected|failed` states (port `listState` + copy). - M
- **E2-S4** Cancel one / cancel all with verbatim engine errors. - S
- **E2-S5** Markets page: search, favourites (localStorage), volume/change
  columns fed by tickers. - M
- **E2-S6** Order validation vs market config incl. the unusable-config case
  ("this market is misconfigured - not you"; OFE lesson from
  `qty_step_size=100` WETH). - M

## E3 - One-signature onboarding ⭐ (design: Account Flow, Phase 1)
*As a CEX migrant I connect and can trade after one signature.*

- **E3-S0** ❗ Chain findings first: cost & feasibility of
  register-proxy+gas-seed in one `utility.batchAll`; is registration fee-less;
  D-2 answer with Tejas. - M, **blocks S2**
- **E3-S1** Onboarding state machine (resumable, idempotent; localStorage;
  chain-state re-inspection on load) + tests for every resume path. - L
- **E3-S2** Connect UI per design: extension detect, account pick, single
  explicit consent screen (plain-language explanation of the proxy), progress
  ("setting up your trading account"), done. - L
  AC: fresh wallet → trading-capable in ≤4 actions, exactly 1 signature
  (testnet, faucet-seeded); refresh mid-flow resumes correctly.
- **E3-S3** Trading-key encryption + password modal + unlock flow (port
  `tryUnlockTradeAccount` pattern). - M
- **E3-S4** Advanced section: export key, view both addresses, manual
  transfer, revoke proxy. - M
  AC: revoke works end-to-end; after revoke, orders fail with a clear message.

## E4 - One-balance model ⭐ (design: Account Flow, Phases 2-3)
*As a CEX migrant I see one balance and never perform an account transfer.*

- **E4-S1** `balance/selectors` (UnifiedBalance: total, availableFor,
  settling) + tests incl. dust/float edges. - M
- **E4-S2** `hopOrchestrator` state machine reusing `computeCoverableShortfall`
  et al.; consent step feature-flagged pending D-1. - L
- **E4-S3** Balance UI: one number everywhere; "settling" chip with honest
  ETA; Advanced shows the raw split. - M
- **E4-S4** Wire order placement to the orchestrator (auto-hop before
  insufficient-balance can ever show). - M
  AC: with 0 trading / 100 funding, placing a 20 USDT order succeeds with at
  most one inline confirm and zero navigation.
- **E4-S5** Bridge-out path through the orchestrator (OFE auto-move parity,
  MM copy). - M

## E5 - Add money ⭐ + auto-gas + multi-chain registry
*As a CEX migrant I deposit from any Hyperbridge chain and it lands tradable
with gas handled.*

- **E5-S1** **Bridge chain/route/token registry** (ARCH-LL §5): typed
  registry + per-env JSON, replaces the hardcoded Sepolia route; all call
  sites and selectors read it; per-chain RPC failover lists (free-first). - L
  AC: adding a chain is a JSON-only change proven by adding a second testnet
  route; planted bad registry entries fail validation with named errors.
- **E5-S2** Bridge-in on synced lib: chain selector (grouped EVM/Polkadot),
  ETH display-name for WETH, per-route fees shown, settling state into E4. - L
- **E5-S3** Substrate-source deposits (Polkadot-ecosystem chains via
  Hyperbridge - wallet role: Polkadot.js-family extension as funding
  source). - L
- **E5-S4** Auto-swap 1.5 PDEX on arrival + reassurance copy + liquidity-fail
  fallback (D-4). - M
- **E5-S5** Dev-only funding utility against the integration backend
  (faucet client; excluded from production builds by env flag). - S
- **E5-S6** ✅ DONE 2026-09-15. Withdraw / ready-to-claim surfaced inside
  activity + balance settling (no orphaned claim page). - M

  This was not a missing convenience, it was a MISSING HALF. Moving trading ->
  funding is two actions: the engine queues the withdrawal, then
  `ocex.claimWithdraw(sid)` releases it. The app only ever did the first.
  `WithdrawsProvider` was never mounted, nothing called the claim path, and the
  success toast said the money "will be credited in a few minutes". Withdrawn
  funds were claimable and unreachable, with nothing on screen looking wrong.

  Provider mounted inside `ConnectWalletProvider` (claiming needs the signer),
  `ReadyToClaim` added to the Withdrawals tab, and the toast now names the
  action the user still has to take. `src/lib/wallet/claims.ts` owns the
  decision logic and is tested.

  Settling is reported separately from claimable, because core's
  `groupWithdrawsBySnapShotIds` filters to READY before grouping - so reading
  only its output makes a withdrawal in flight indistinguishable from no
  withdrawal, which is an empty panel shown to the person who just moved money.

## E6 - Simple trade + activity ⭐
*As a CEX migrant I buy/sell with an amount and read my history in sentences.*

- **E6-S1** SimpleTrade: amount-only market order, quote preview
  (orderbook-derived est. fill), zero popups; Simple↔Pro toggle persisted. - L
- **E6-S2** Activity feed: mapper (tested) + day grouping + CSV export. - M
- **E6-S3** Notifications: fills/cancels/deposits via subscriptions → sonner
  toasts + inbox list. - M

## E7 - Brand, kit, polish
- **E7-S1** Mitra tokens from brand guide (rename Mitra Markets→Mitra Markets
  everywhere incl. package name); functional colors untouched. - M
- **E7-S2** Component kit build-out (~15 primitives) + replace ad-hoc UI. - L
- **E7-S3** Landing page (pre-rendered), nav audit - no dead links (design
  principle; Header currently has one route). - M
- **E7-S4** Mobile layouts per `*Mobile.dc.html` mockups. - L
- **E7-S5** i18n: move all new strings into i18next catalogs. - M

## E8 - Compliance & launch readiness (R2 gate)
- **E8-S1** Legal pages from the five PDFs; footer links. - S
- **E8-S2** Excluded-jurisdictions gate. - M
- **E8-S3** Reown/WalletConnect domain allowlist + metadata for
  mitra.exchange; Google RPC key referrer update. - S
- **E8-S4** DNS/routes: staging.mitra.exchange, prod cutover runbook. - M
- **E8-S5** Perf pass: bundle budget (<1 MB largest chunk; OFE's remixicon
  lesson - check barrel imports), code-split Pro terminal. - M

## E9 - Mainnet launch gate (S2→S3)
- **E9-S1** Security review of trading-key handling + any D-1 proxy-scope
  widening. - L
- **E9-S2** Mainnet env file; mainnet bridge registry (every
  Hyperbridge-supported chain: HFT addresses per token per chain from the
  Hyperbridge team); fee flags on with quoted relayer fee; RPC keys
  restricted to mitra.exchange domains. - L
- **E9-S3** **Pair-registration sanity checker** (D-6): script validating
  every mainnet pair's step/tick/precision/volume params are mutually
  satisfiable vs token decimals BEFORE listing - the testnet P1 made this a
  launch gate, since there is no public beta to catch it. - M
- **E9-S4** Mainnet backend readiness sign-off (D-5): Rust server + engine +
  Hyperbridge mainnet routes live; dress-rehearsal (S2) real-money smoke
  tests with small amounts, access-gated. - external + M
- **E9-S5** Stealth-to-launch runbook: DNS cutover, access gate removal,
  Reown/analytics go-live, rollback plan. - M

## E13 - Field-reported bugs (2026-08-07)

*Found by Ajeesh using the app - none of them by 219 passing assertions.*

- **E13-S1** ✅ Dead "Home" nav link. `/` redirects to `/markets` (AD-15), so
  the link returned you to the page you were on. Removed; the logo remains the
  home affordance.
- **E13-S2** ✅ Pro tab crashed to a black page. The Pro order form reads
  `market.baseAsset.id` unguarded while Simple guards every access, so mounting
  Pro before the market list resolved threw and unmounted the tree. Fixed with a
  readiness gate AND an `ErrorBoundary`, because the next such fault should
  degrade rather than blank.
- **E13-S3** ✅ No initial connect prompt. The tour card was doing two jobs -
  explaining, and being the only way in - so dismissing it removed the way in.
  Split into a separate `ConnectPrompt` that cannot be dismissed and vanishes on
  connect.
- **E13-S5** ✅ The real cause of the black page: an order's `market` field is
  the market OBJECT, not a string. `<span>{o.market}</span>` threw "Objects are
  not valid as a React child". Four render sites fixed via `marketRef.ts`.
  **And it silently broke the cancel button I shipped an hour earlier** - the
  same object went into the eligibility check, which could not parse a market
  from it and disabled cancel permanently. Every one of its 33 tests passed,
  because every one fed it a string.
- **E13-S4** 🟡 PARTIAL 2026-08-09. Six component suites now: ErrorBoundary,
  ListState, UnlockModal, CancelOrderButton, Deposit (the withdraw gate) and the
  orderbook service provider. Still to do: Header, TourCard, ConnectPrompt, the
  connect flow, and the two trade screens. - M
  *Both defects found in this area were in the TESTS, not the code - a negative
  assertion on a selector that never matched, and a shared fixture that left the
  button disabled. Rules 12 and 13 came out of them.*

## E12 - OFE parity gaps (measured 2026-08-07)

*As a trader I can do everything OFE lets me do, or MM is not a replacement.*

Measured, not remembered - see `docs/PARITY-MATRIX.md` for the method. A hook
existing in `src/core` does NOT count as parity; MM vendored the whole data
layer, so almost everything is present and unreachable.

**Blocking - MM is not usable without these**

- **E12-S1** ✅ DONE. Single 2026-08-07, cancel ALL 2026-09-15 - the fuller
  note is in the sprint section below; this entry said PARTIAL for a day after
  that shipped, which is how a backlog starts lying. One `CancelOrderButton`
  used by both open-orders surfaces, eligibility and error wording in a tested
  import-free module, and `lib/orders/cancelAll.ts` for the scope question.
  *The only item where MM's current state is worse than having no feature: it
  lets a user create an obligation and gives them no way to retract it.*
- **E12-S2** ✅ DONE 2026-08-09. Trading-account unlock, gating cancel,
  withdraw and both order forms. Two things it does that the obvious version
  does not: it never prompts an extension user (only a local keypair can be
  locked, and `signingRoute` mirrors the data layer's own test for which signer
  a write uses), and it RESUMES the held action after unlocking rather than
  making the user click again. Dismissing discards the held write.
  Export is still ungated because export is not built - see E12-S4.
- **E12-S3** ✅ DONE. Add 2026-08-09, remove and the slot rule verified
  2026-09-15 (below). **Add was broken in a way
  nothing would have caught:** the connect flow generated a fresh mnemonic and
  fed it to the IMPORT path, which asks the engine whether the address is
  already registered and refuses when it is not. A key generated a millisecond
  earlier never is, so creation failed 100% of the time with "No funding account
  linked to this trade account." It now calls `onRegisterTradeAccount`, which
  submits `register_proxy` and stores the key only after.
  ✅ **DONE, claim was stale. Verified 2026-09-15.** Remove and the max-3 rule
  both exist on `/wallet/accounts`. Removal is two DIFFERENT actions, not one:
  `onRemoveTradingAccountFromDevice` forgets the key here, and
  `onRemoveTradingAccountFromChain` unregisters the proxy - and only the second
  frees a slot. `lib/account/removal.ts` (30 assertions) decides which needs
  typed confirmation and which also ends the session. The slot count reads
  ProxyLimit from the runtime rather than assuming 3, and is shown always, since
  someone about to create their third account benefits more from knowing than
  someone who already cannot.
- **E12-S4** ✅ DONE, claim was stale. Verified 2026-09-15. Export and JSON
  import both ship on `/wallet/accounts`, wired to `onExportTradeAccount` and
  `onImportFromFile`, with `lib/account/backup.ts` (17) and `importBackup.ts`
  (25) behind them.

  Two details worth keeping. The provider's own export swallows its failure in
  `catch (error) { console.log(...) }`, so a wrong password produced no file, no
  message and no clue - a button that looks broken rather than a password that
  was rejected. The page unlocks the pair itself first, so the failure surfaces
  somewhere it can be shown. And an account registered on chain whose key is in
  another browser is LISTED and explained but offered no export button, because
  that file cannot be produced from here (learnings 6.1: hiding it would make
  "does not exist" and "not usable here" look identical).

  There is no MNEMONIC export and there cannot be: a mnemonic is not recoverable
  from a stored keypair. The encrypted JSON file is the escape hatch, and the
  mnemonic is offered once at creation.
  *The custody escape hatch. Non-negotiable for a self-custodial exchange - and
  now doubly load-bearing: recovery-phrase import is the remedy MM offers a user
  whose trading account was created in a different browser, so it is on the
  critical path for a real, reported failure rather than a hypothetical one.*
- **E12-S5** ✅ DONE 2026-09-15. Faucet, at `/faucet`.
  *MM develops against testnet; without it there is no way to get funds in-app.*

  `src/lib/faucet/faucet.ts` (39 assertions) and `api.ts`. Four things in it
  are not ports of OFE's version:

  - **The API key is optional, and empty by default.** This is a static SPA:
    nothing of ours sits between the browser and the faucet, so a key set here
    is inlined into the public bundle, which is what OFE does. The client now
    sends `X-API-Key` only when a key is configured, so the same code supports
    a reverse proxy that attaches the credential server-side. `.env.example`
    carries the nginx block. The decision is the deployment's, not the code's.
  - **Token ids are WIRE values, and the label is derived from them.** The
    native token displays as AKSUM and transmits as PDEX (learnings 1.9), so a
    list built from display symbols would fail for exactly one token and look
    fine in any test that used USDT.
  - **The primary button performs the step it names.** OFE shipped the label
    half of learnings 5.8 row two and left the button `disabled`, so "Select a
    token" rendered grey and did nothing.
  - **The existential-deposit note is shown BEFORE the request**, when the
    native token is picked, rather than being discovered at a disabled transfer
    button later (learnings 5.11). It is phrased as a fact about the chain, not
    a claim about the drip: the service returns `amount` as a string with no
    confirmed contract on whether it carries a unit, so it is never parsed.

  No wagmi. OFE autofills the Sepolia address from the connected EVM wallet;
  importing `useAccount` would drag WalletConnect and the Coinbase SDK onto this
  route, against learnings 7.3a. The Polkadex address autofills from the
  profile, which is already mounted; Sepolia is pasted.

  **Unverified:** no request has been made against the real service from this
  app. The endpoints, field names and header are read from OFE's `api.ts`, not
  guessed, but the round trip is E1-S4 walkthrough work.
- **E12-S6** ✅ DONE 2026-09-29. Price chart on the UDF datafeed.

  `lib/chart/udf.ts` (parser, windows, polling, precision, states),
  `lib/chart/datafeed.ts`, `lib/chart/theme.ts`, `config/datafeedProxy.ts`,
  `components/trading/PriceChart.tsx`. 71 assertions across five files.

  - **The gateway secret never reaches the browser.** The browser asks
    `/datafeed` on its own origin; vite's proxy (dev, preview) and nginx
    (production, secret in a root-only include) add `X-Gateway-Secret`. OFE
    bundles it. A test fails if `GATEWAY_SECRET` is ever added to the allowlist.
  - **Built for the 100k-requests-a-month cap, which is shared.** Same-origin
    means no CORS preflight (half the requests). Windows are floored to 15s so
    every viewer sends the same URL, and the nginx example caches 15s with
    `proxy_cache_lock`. No polling while hidden; 429 backs off to 5 minutes.
  - **The parser refuses to lie**: a missing price drops the bar rather than
    drawing it at zero, bars are sorted and deduped, axis precision comes from
    the prices so a 0.00012 pair is not a flat line at 0.00.
  - Candle colours read `--up`/`--down`, so the light theme and red-up apply.

  **Unverified:** nginx syntax (none in the sandbox), and no request has reached
  the real gateway through either proxy. **Deploy step:** the `/datafeed/` block
  in `deploy/nginx.conf.example` must be added on the VPS, or the chart shows
  "could not be loaded" with a console line naming the missing proxy.

  **Found while building it, fixed in their own commits:**
  - Every production build had failed since 2026-09-14 (`URI malformed`, brand
    plugin hook ordering). preflight now builds and inspects the artifact
    (`scripts/check-build.mjs`).
  - Bridge execution was off in every build: the code read an env key nothing
    injects. And the bridge declared OFE's host to wallets. `envReads.test.ts`
    now fails on any read of an undeclared key.

  **Follow-ups, not done:**
  - The cap still does not fit real traffic without streaming or a shared
    cache; the nginx cache is what makes it plausible, and it is untested.
  - The env allowlist's `note` strings ship in the bundle (main.tsx imports
    envKeys for the runtime check). Documentation only, no values, a few KB.
  - A Google API key ships in the bundle inside an RPC URL. Allowed by rule 7
    only if referrer-restricted; SPRINT-03 lists that restriction as pending.
  - Every host this app is served from must be on the Reown project's allowed
    domains, now that WalletConnect is actually on.
  *Large and visible, but blocks nobody - deliberately after the four above.*

**Significant**

- **E12-S15** ✅ P4 fee legibility, done 2026-08-07. Bridge costs grouped by
  who pays, source gas reported as unquotable rather than zero, and the
  "you need PDEX to receive tokens and you hold none" case given three states
  and its own prose. See `src/lib/bridge/feeBreakdown.ts`.
- **E12-S16** ⛔ **LAUNCH GATE.** Auto-swap a slice of an incoming bridge
  transfer into PDEX for gas. - L, **blocks mainnet launch**

  *Re-prioritised 2026-08-08 on one fact from Ajeesh: there is no faucet on
  mainnet, only real tokens.* That turns this from a convenience into the
  difference between a usable product and a closed loop:

  - Polkadex charges its network fee in PDEX.
  - A first-time user holds no PDEX.
  - They cannot obtain PDEX without a transfer that itself needs PDEX.
  - On testnet the faucet broke the loop. On mainnet nothing does.

  Without this, every new user must already hold PDEX before MM is usable at
  all - which is precisely the CEX-migrant the PRD is written for, turned away
  at the first screen. The fee panel now states the deadlock honestly rather
  than pointing at a faucet that will not exist, but honesty is not a fix.

  **The hard part is chain-side, and it is a question for Tejas (D-7):** the
  swap itself has to execute somewhere, and executing on Polkadex costs the gas
  the user does not have. So one of these has to be true, and we do not know
  which:
  1. the relayer or the bridge pallet can seed the existential PDEX as part of
     delivery, before the recipient needs any;
  2. the swap happens on the SOURCE side, so what arrives is already part PDEX;
  3. a fee-payment mechanism lets the destination extrinsic be paid in the
     bridged asset rather than PDEX (`payWithAnotherFee` exists as a flag in
     core - is it real on mainnet?).

  Option 3 would be the cleanest and would remove the problem rather than route
  around it. Ask before designing.

  *Until it ships:* `autoGasEnabled` stays `false` so the app does not promise
  it, and the copy names the real exit - arrive holding PDEX.

- **E12-S7** ✅ DONE 2026-09-21. Notifications centre, in the header at every
  width.

  **A UI story only, and that is the finding.** The store, the persistence and
  the producers all already existed in the vendored core: the subscription
  provider has been pushing fills, cancellations, transfers and claims into
  `onPushNotification` the whole time, and they persist across reloads. Nothing
  rendered any of it. Third instance of this exact shape - the favourite star
  toggled a value nothing called (E12-S12), and withdrawn funds were claimable
  by a provider that was never mounted (E5-S6).

  `src/lib/notify/notificationLog.ts` (27 assertions) plus
  `components/common/NotificationsPanel.tsx` (17). The display layer exists
  because of three MEASURED properties of that store, not three suspicions:

  - **Duplicates are guaranteed.** Per learnings 7.2d the engine publishes every
    order event to both the trade-address and main-address channels and the
    frontend subscribes to both, and `onPushNotification` does not dedupe. So
    one fill was going to appear twice with a badge reading 2. Collapsed on
    message, description and tone within two seconds - on STATE, not on channel,
    since gating on subscription would silence anyone who only has one. The
    collapse is shown as `x2` rather than hidden, because a fill that really
    happened twice is indistinguishable from one published twice.
  - **Ids collide, and ids are the dismissal key.** Written up with the
    reproduction in `KNOWN-ISSUES.md`. React keys are built here instead.
  - **Array order is unreliable**, because the 16-entry cap evicts the
    second-newest. Also in `KNOWN-ISSUES.md`. Sorting by date is what makes the
    survivors presentable; the lost entries cannot be recovered from here.

  Also: the unread count is in the button's accessible NAME, not only in the
  badge, since a badge is a coloured dot to a screen reader. No badge at zero.
  A lost timestamp renders no time rather than "just now", which here would be a
  claim about when an order filled. A corrupt store renders the empty state
  rather than taking the app down, which is the favourites defect again
  (localStorage is user-controlled and there is no server to blame).

  Five planted defects, each caught.
- **E12-S8** 🟡 PARTIAL 2026-09-15. Both halves now exist but neither has run
  against a chain. The transfer form ships with a real quoted fee (E17-S13) and
  ready-to-claim ships as `ReadyToClaim` in Activity (E5-S6). What remains is
  the walkthrough: `docs/E1-S4-WALKTHROUGH.md` sections 4 and 5.
- **E12-S9** ✅ ALREADY DONE, claim was stale. Verified 2026-09-15: `Trade.tsx`
  has a LIMIT/MARKET toggle and LIMIT is the DEFAULT. The Pro form has a price
  field gated on `type === "LIMIT"`. The backlog said "MM has Market only",
  which was true of the simple view only - that one is market-by-design and
  says so.
- **E12-S10** 🟡 PARTIAL 2026-09-15. Click-to-fill shipped. Auto top-up not.

  `src/lib/trading/clickToFill.ts` (19 assertions) plus
  `components/trading/OrderbookSide.tsx` (8). The feature is four lines of
  behaviour; the reasons are the value:

  - **The row shows one value and fills another.** `num()` groups thousands for
    legibility, so handing the RENDERED price to the form sends "1,234.50" to
    the engine - and it looks correct on screen the entire time, which is why it
    would survive review. Same display-versus-wire split as learnings 1.9, and
    easier to miss here because both are the same number.
  - **No scientific notation, ever.** `String(0.0000001)` is `"1e-7"` and
    `rust_decimal` rejects it (learnings 7.2d). A low-priced pair produces
    exactly those numbers, so `toPlainDecimal` is what stands between the book
    and a rejected order.
  - **A click forces LIMIT.** The price field is not even rendered on MARKET, so
    a click there would set an invisible value and the feature would read as
    doing nothing - the 5.8a defect. Switching type is visible, which is what
    makes doing it on the user's behalf acceptable; it is also announced to a
    screen reader, which cannot see the tab move.
  - **It never touches side or amount.** Flipping side would mean someone who
    clicked to READ a price finds Buy has become Sell with submit as the next
    thing they press. Filling amount too would leave a complete order on screen
    after one stray click. `fillableSize` exists for a future explicit control.

  A row with no usable price renders as plain text, not a dead button
  (learnings 5.8a again). All four properties were proved by planting the
  defect and watching the suite fail.

  **Still to do: move-and-trade auto top-up.** Placing an order with too little
  trading balance should offer to move the difference from funding rather than
  failing. Deliberately not bundled in: it moves money, so it needs the
  capacity rules in `lib/wallet/capacity.ts` and a confirmation, and that is a
  separate piece of work from filling a number into a field.
- **E12-S11** ✅ DONE 2026-09-15. Export on Order history and Trade history.

  `src/lib/export/csv.ts`, 27 assertions. Two failure modes, and the second is
  the one that usually gets skipped:

  - **Escaping.** A comma or a quote in a market name shifts every column after
    it, so the file opens with the price under "status" and nothing tells the
    user to distrust it.
  - **Spreadsheet injection.** Excel, LibreOffice and Sheets execute a cell
    starting with `=`, `+`, `-`, `@`, tab or CR. These files are built from
    engine data and are meant to be opened in a spreadsheet and forwarded to an
    accountant, which is precisely the path that makes it matter. Dangerous
    leads get a `'` prefix.

  Known trade, written into the tests: a negative NUMBER is prefixed too, so it
  lands as text and will not sum. Correctness of the file beat convenience,
  because the alternative is trusting that every negative-looking string is
  really a number. If a finance user reports totals not summing, that is why.

  Deposits and Withdrawals now have it too. They share `TxList`, so they share
  one export; the filename label is passed in rather than derived, so the two
  tabs cannot produce identically-named downloads.
- **E12-S12** ✅ DONE 2026-09-15. The star toggles and persists.

  The mechanism already existed in core - `onUserFavoriteMarketPush` toggles
  despite the name, and writes to localStorage. Nothing had ever called it, so
  the star rendered filled or hollow and did nothing: the "does nothing" defect
  of learnings 5.8a, reported twice in OFE before anyone traced it.

  **The row had to stop being a `<button>`**, because a button cannot contain a
  button. Two real buttons now: the star, and the name to navigate. The trade is
  that clicking anywhere on the row no longer navigates, and it is written into
  the code rather than left to be discovered.

  **A crash was fixed alongside it.** `getFavoriteMarkets` did a bare
  `JSON.parse` INSIDE THE PROFILE PROVIDER. Corrupt storage - a tab closed
  mid-write is enough - threw during init and the app did not render, with the
  bad value in the user's own browser and no screen left to clear it from.
  Valid JSON of the wrong shape was quieter: `JSON.parse('"PDEX-2"')` is a
  string, `.includes()` matched substrings, and the toggle then spread it into
  one entry per character and wrote that back. `parseFavourites` returns [] for
  both, with 19 assertions.
- **E12-S13** ⛔ BLOCKED on the feature, not on the UI. Verified 2026-09-15:
  `useClaimReward` still has no caller, and it should not get one yet.
  `ENABLE_LMP` is `false` in every config, and `Rewards.tsx` already does the
  right thing under learnings 5.8 row one - it SHOWS the page with a "Coming
  soon" badge rather than hiding it, so the feature is anticipatable.

  Building a claim button against a disabled feature means shipping a control
  nobody can exercise and I cannot test. Reopen when LMP is turned on; the story
  is then small.
- **E12-S14** 🟡 PARTIAL 2026-09-15. Maintenance mode shipped. The other two
  are blocked on a decision, not on engineering - see below. - M

  **Maintenance mode is live.** `src/lib/maintenance.ts` (15 assertions) plus
  `components/layout/Maintenance.tsx`, checked in `App` before any route mounts.

  It existed as configuration that nothing read. `MAINTENACE_MODE` and
  `UNDER_MAINTENACE` were both in the env allowlist and had no callers, so
  setting the flag on the server did nothing whatsoever - the worst state for a
  switch whose only job is to be reached for in a hurry.

  Three decisions in it:

  - **Both spellings work.** The env key is misspelled ("maintenace"), kept from
    OFE so one env file feeds both apps. The predictable failure is an operator
    mid-incident typing the word correctly, seeing nothing happen, and
    concluding the feature is broken. Accepting both is one `||`.
  - **An unreadable value means UP.** A false negative costs a slower incident
    response; a false positive is an outage nobody ordered.
  - **It returns early instead of showing a banner**, and the notice renders
    outside `AppShell`. A maintenance message framed by a full navigation
    invites the user to go and confirm it themselves, one dead route at a time.

  `reachableDuringMaintenance` is written and currently matches nothing, because
  the legal routes it names do not exist. Deliberate: that question is easy to
  answer now and easy to miss when the legal pages are added later by someone
  not thinking about maintenance.

  **Legal pages ship with interim copy, on Ajeesh's instruction (2026-09-21):
  scaffolding plus default wording until counsel-reviewed text exists.**
  `/legal`, `/terms`, `/privacy`, content in `src/config/legal.ts`, 19
  assertions.

  - `LEGAL_INTERIM` is true and every page carries a non-dismissible notice
    above the content saying this is not a final agreement. Replacing the text
    means swapping the `sections` arrays and setting that flag false; the banner
    disappears on its own.
  - **The privacy text is factually about THIS codebase, not a template.** It
    states that replays hide all text, all inputs and all media, and a test pins
    that claim to `REPLAY_POLICY` - so relaxing a mask flag for debugging fails
    the suite instead of turning the page into a false statement about privacy.
    It also states that no analytics script is loaded, which is true:
    `GA_MEASUREMENT_ID` is declared and read by nothing.
  - The terms say the things a template would get backwards: no custody, no
    counterparty, the trading key is unrecoverable and lives in one browser
    (learnings 6.1), test tokens have no value, and fees are not refunded on a
    failed transaction.
  - A test refuses TODO, TBD, `[insert`, `{{` and similar, so a placeholder
    cannot ship looking finished.
  - **Links live in the settings modal and the nav drawer, not a footer.** A
    footer costs vertical pixels on the trading screen, which learnings 3.1
    measured at about 660 usable on a common Windows laptop. Overlays are
    reachable at every width (learnings 3.6) and cost no layout. They open in a
    new tab because a legal page is a reference lookup: navigating in place
    unmounts the trading view (learnings 5.10).
  - `LEGAL_ROUTES` is the single source for the router AND the maintenance
    allowlist, with a test asserting they are the same set. The allowlist
    previously named three paths that did not exist.

  **Geoblock needs an infrastructure decision first.** A browser cannot
  determine a user's country honestly - anything client-side is a guess that
  both fails for real users and stops nobody who does not want to be stopped. It
  has to come from a CDN or reverse-proxy header, or an IP service called
  server-side. Until that source exists there is nothing truthful for the
  frontend to render, so this stays open rather than being faked.

**Explicitly NOT pursued** (reasons in the parity matrix): marketing landing
page, cexOnRamp, stop-limit, portfolio fiat valuation, the native-chart toggle,
the Hyperbridge iframe embed.

## E11 - First-run walk-through (added 2026-08-07, from the UX bundle)

*As someone who has never used a DEX, I understand what this asks of me before
it asks.*

Grounded in `docs/UX-PATTERNS.md`. Note what the nine prototypes contained: no
walk-through of any kind. This is new design, and the bundle's contribution is
the vocabulary plus one clear warning - both consumer files render a help strip
gated on nothing, which would greet a user on their four-hundredth visit with no
way to dismiss it.

- **E11-S1** ✅ DONE 2026-08-07. Tour decision logic (`src/lib/onboarding/tour.ts`)
  - which step, whether to show, progress - import-free and tested. - S
- **E11-S2** ✅ DONE 2026-08-07. `TourCard` on the landing page, above the hero.
  Not a modal, dismissal persisted under a versioned key, "Look around first" on
  every step. The connect step opens the wallet modal rather than linking to a
  route, because linking it anywhere would be a dead link dressed as a step.
- **E11-S3** ✅ DONE 2026-08-07. `useTourFacts` derives the four booleans in ONE
  place from profile, funds and order history. Three judgement calls recorded in
  the file: a wallet without a proxy is not connected; any positive free balance
  counts (not "enough to trade", which is a per-market question the tour must not
  answer differently from the order form); one order counts, filled or not, so a
  resting limit order does not strand someone on step 3 forever.
- **E11-S7** Markets has no failure state. `useMarkets` returns
  `loading: !isReady` and the provider exposes no error at all, so a failed
  markets load spins forever rather than saying so. Note this is NOT the rule-3
  violation the other lists had - it never claims "no markets found" on a
  failure, because `isReady` stays false. An eternal spinner is a milder lie,
  but it is still one, and Markets is now the front door. - M
- **E11-S4** Activity in plain language, grouped by day ("Bought 200 PDEX"),
  with Polkadex's status vocabulary so a bridging transfer reads `Processing`
  rather than a hardcoded `Done`. - M
- **E11-S5** First-order confirmation as review → pending → success, not the pro
  terminal's bare toast. Toast is right for a trader's tenth order that day and
  wrong for anyone's first. - M
- **E11-S6** Bottom sheets with a drag handle, and back affordances on pushed
  screens - both from the mobile prototype, both carried to desktop. - M

## E10 - Inherited debt (added 2026-08-07, post-fork)

*As a developer I am not paying interest on decisions made for a different app.*

Measured at the fork point, not estimated - counts are in
`docs/INHERITED-DEBT.md`. **Do not schedule a debt sprint.** Every item is
cheapest paid while already inside the file for another reason, and a dedicated
refactor produces the largest untested diff in the project's history.

Two exceptions are scheduled deliberately, because both get more expensive with
every week of new code written against them. They are the only two here with a
sprint attached.

- **E10-S1** ✅ DONE 2026-08-07. Removed `process.env` from `src/core` (21 reads, 3 files). Core reads
  an injected config object, passed once at startup; `envKeys.ts` stays the
  source, this changes who reads it. - M, **Sprint 2**
  AC: zero `process.env` references under `src/core`; `vite.config.ts` no longer
  needs a define per core key; a config change takes effect on restart rather
  than requiring a rebuild.
  *Why now:* the bridge registry (E5-S1) will add many more keys. Every one
  added first has to be undone here.

- **E10-S2** Rename `utils/orderbookService/appsync/` to `engine/` (15 files).
  - S, **Sprint 2**
  AC: no path or identifier named `appsync`; `tsc` clean; tests pass.
  *Why now:* not cosmetic. That name is why `JSON.parse` on an engine reply
  looked reasonable to whoever wrote it, and that shipped as a defect where
  successful orders reported as failures. Rename before anyone writes new
  modules into a directory named after a retired AWS service.

- **E10-S0** ✅ DONE 2026-08-07. Removed `@ts-nocheck` from
  `engine/helpers.ts` and fixed the five errors it hid, one of which was a live
  rule-3 violation (`fetchListFromEngine` returning `undefined` for a null
  field, which the caller renders as an empty list). - S

Paid opportunistically, never scheduled:

- **E10-S7** Remove the 9 remaining `@ts-ignore` comments, on contact. Each is
  a scoped version of the same bet that E10-S0 lost. - S each

- **E10-S3** Six files over 400 lines: extract decision logic into pure,
  import-free modules AS THEY ARE TOUCHED. Refuse to add to them. - L
- **E10-S4** 35 `: any` in the forked trees: remove per file on contact. Never
  add one. - M
- **E10-S5** `next/navigation` shim: have core take navigation as a callback,
  delete `src/shims/`. - S
- **E10-S6** `MAINTENACE_MODE` / `UNDER_MAINTENACE` misspelling: rename with a
  one-release fallback, then drop it. - S, good first task


---

## Dependency spine

```
E0 ──▶ E1 ──▶ E2 ──────────────▶ E6 ─▶ E7 ─▶ E8 ─▶ E9
        │                        ▲
        ├─▶ E3 (S0 chain gate) ──┤
        └─▶ E4 ──▶ E5 ───────────┘
```

## Day 1 (2026-08-07) execution order
1. E0-S1 git re-init (protects everything else)
2. E1-S1 sync tooling → E1-S2 the sync itself (the long pole - start early)
3. E0-S3 test harness (needed to prove the sync)
4. E3-S0 chain questions to Tejas (async - answers gate R1 flagships)
5. If time: E1-S4 smoke loop on PDEX-2


## Added 2026-08-08, from a screenshot of /trading/PDEXUSDT

The user's report was "Trade screen looks empty." It was not empty - the order
book had live orders and three recent trades in it. The screen was misreporting
what it had.

### E11-S7 Markets and the orderbook service have no failure state - DONE

Was carried debt. It turned out to be deeper than "Markets spins forever":
`OrderbookServiceProvider` called `enable().then(...)` with **no `.catch`**, so
a rejected `getMarkets()` produced an unhandled rejection, `setState` never ran,
`isReady()` stayed false, and every consumer - all of which compute
`loading: !isReady` - spun until the tab closed. One missing catch, in the
single source of markets and assets for the whole app.

Fixed: `isError` / `errorMessage` on the provider, `loading: !isReady && !isError`
in `useMarkets`, and Markets now uses the shared `ListState` instead of its own
inline version, which had no failure branch at all. Five tests in
`provider.test.tsx` are the E1-S4 kill-test in unit form.

### E13-S6 Ticker figures must not invent a price - DONE

`num(undefined)` returns `"0"`, so `Last 0`, `24h 0.00%` and `Volume 0` were
rendered for a market with no ticker data - identical pixels to a market that
really did last trade at zero. Worse, the tone was
`price_change_percent_num >= 0 ? "up" : "down"` and `undefined >= 0` is false,
so an unknown change was painted red: a loss the app had no evidence for.

`src/lib/trading/tickerDisplay.ts` separates absent from zero, with a fourth
"unknown" tone. `num()` was deliberately left alone - it has call sites where a
missing figure genuinely is zero.

### E13-S7 Account-scoped lists must not spin for a signed-out visitor - DONE

`useOpenOrders` returns `isLoading: !shouldFetchOpenOrders || isLoading || isFetching`.
With no account, `shouldFetchOpenOrders` is false, so `isLoading` is
permanently true and the panel spins forever waiting for a list that will never
be requested. Six panels were affected: one on Trade, five on /activity.

`resolveListState` gained a `disconnected` state, checked **before** loading for
the same reason failure is checked before emptiness - the hooks report "cannot"
as "waiting". `useIsConnected()` replaces the boolean that was written out at
five call sites and omitted at eight.

### E13-S8 No em or en dashes - DONE

112 of them across 16 authored files, inherited from the design prototype and
from my own writing. Swept, and `scripts/check-dashes.sh` now blocks their
return in preflight. `design/` is excluded: those are design-tool exports and
editing them would diverge the archive from the artefact.

### E10-S9 Turn on `noUnusedLocals` - NOT DONE, P3

Running it once found the dead fee-token plumbing (see INHERITED-DEBT.md), which
is worth more than the flag. Nine findings remain and six of them are that
plumbing, which must not be deleted - if D-7 comes back yes, uncommenting those
six lines is the whole implementation. So the flag cannot be turned on without
first resolving D-7, or accepting six suppressions, which the rules forbid in
bulk.

Remaining three, all cosmetic: an unused type import in `core/helpers/graphql.ts`,
a dropped `hasStyle` prop in `core/utils/decimals.tsx`, an unused re-export in
`core/validations/index.ts`.


## From Sentry, read 2026-08-09

Project `polkadex-2v/mitra-markets-fe`. Three unresolved issues, 13 events
total, all from `environment: mm-dev` against `localhost:3000`. No production
traffic exists yet, so this is our own testing.

Dashboard: https://polkadex-2v.sentry.io/issues/?project=mitra-markets-fe

### The three issues

**MITRA-MARKETS-FE-1** - "Objects are not valid as a React child (found: object
with keys {id, name, baseAsset, quoteAsset, ...})". 8 events between
2026-08-08T05:17Z and 19:25Z. This is the Pro-tab black page. The fix
(`marketRef.ts`, commit 5bc2e69) landed at 19:28:30Z - **three minutes after the
last event**, and there have been none since. Fixed, and safe to resolve in
Sentry.

**MITRA-MARKETS-FE-2 / -3** - "tickerNumber is not defined" and "tickerChange is
not defined", in `SimpleTrade` and `MarketBar`. 5 events, all within one minute.
**These were mine and they are a process defect, not a code defect.** I wrote
the usages of both functions into `Trade.tsx` in one step and the import in the
next. Between those two steps the file referenced both with no import, the dev
server hot-reloaded that state, and the running app crashed. `tsc` was only run
after the second step, so it never saw the broken window. The import is present
and the tree is clean. Safe to resolve.

See E13-S9 below - the lesson is worth keeping even though the errors are not.

### E13-S9 Never leave a file importless between edits - P2, process

An edit that adds a call and an edit that adds its import are ONE change. Split
across two writes, the intermediate state is broken code, and against a running
dev server that state reaches the browser. Typechecking after the second write
cannot see it.

Applies to anything hot-reloaded, which is all of `src/`. Cheap to follow: put
the import in the same write as the first use.

### E14-S1 Replay masking: the comment and the code disagree - DONE 2026-08-15

`src/lib/sentry.ts` says, of `replayIntegration`:

> Left unmasked deliberately, and worth revisiting before public launch

But the call passes only `blockAllMedia: true`. `maskAllText` and
`maskAllInputs` are **not** set, so the SDK defaults apply - and both default to
masking. So either the comment is wrong about what is recorded, or the SDK
version behaves differently from its documentation. Both readings are bad:

- If text IS masked, replays are far less useful than the comment promises, and
  someone will waste an afternoon watching a grey rectangle during an incident.
- If text is NOT masked, we are recording wallet addresses, balances and order
  sizes with no explicit decision behind it.

**Newly urgent because of today's work.** `UnlockModal` shipped this session and
contains `<Input type="password">` for the trading-account key. Replay masks
password inputs by default, but "by default" is exactly what this item exists to
stop assuming.

*Done when:* the masking flags are set explicitly rather than inherited, and a
replay of an actual unlock has been watched to confirm what it captured.

### E14-S2 No source maps, so no first-party frames - P2

Every frame in MITRA-MARKETS-FE-1's stack is `node_modules/.vite/deps/chunk-*.js`.
The culprit Sentry reports is `throwOnInvalidObjectType(deps/chunk-57M2WSOO)` -
React's internals. Not one frame points at our code, and Sentry's own triage
note ("first-party frames are usually the best starting point") has nothing to
work with.

In dev this is tolerable because we can reproduce. On the VPS it will not be:
a minified production bundle with no uploaded source map produces stack traces
that name nothing.

Needs `SENTRY_AUTH_TOKEN` in the deploy env (already a blank in `.env.example`)
and a release/upload step in the deploy script - which per the standing rule
must be updated in the same session as the build change.

### E14-S3 Decide the Sentry split, with evidence now available - P2

This has been "Needs Ajeesh" since Sprint 2. The events answer part of it: the
`environment` tag is arriving correctly (`mm-dev`), and filtering by it works.
So an environment split within one project is viable and a second project is not
required. Still Ajeesh's call, but it is now a preference rather than an
unknown.

Related: Sentry is recording coarse geolocation (`user.geo: US, West Bend`)
while `dataCollection.userInfo` is `false`. That geo is derived server-side from
the request IP, not sent by the SDK, so turning userInfo off does not remove it.
If that matters, it is a Sentry org setting, not a code change.

### E14-S4 The issue list is currently honest - keep it that way - P3

Zero noise issues in 13 events: no "Rejected", no ResizeObserver, no wallet
injection races. `IGNORED_ERRORS` is doing its job, or we have not exercised the
paths that produce them. Worth re-checking after the first week of real traffic,
because a list nobody trusts is a list nobody reads - which is what happened to
OFE.


## E14-S5 `@polkadot/keyring: "latest"` in @aksumite/react-providers - P2

Found while publishing 1.0.3.

```json
"dependencies": { "@polkadot/keyring": "latest", ... }
```

A floating `latest` means two apps installing the SAME published version of the
provider can resolve DIFFERENT keyring versions, depending only on when they ran
install. MM and OFE both depend on this package, so their signing stacks can
drift apart without either repo changing a line.

It has already produced a split in MM: `@polkadot/util-crypto` is 12.6.2 at the
top level and 14.0.3 nested under the provider. That duplication is
**pre-existing, not caused by 1.0.3** - the lockfile diff for the upgrade
touched only the provider version, `@types/node`, and a `ws` regrouping. But
`latest` is the mechanism that will keep re-creating it.

Two copies of `util-crypto` matter more than most duplicates: the WASM crypto
backend is effectively a singleton, and `cryptoWaitReady()` awaited on one copy
does not initialise the other. The failure mode is sr25519 signing throwing or
silently producing nothing, which is exactly the area trading-account
registration touches.

*Done when:* the provider pins a real range, is republished, and MM has one
`@polkadot/util-crypto`. A `resolutions` entry in MM would paper over it sooner
but leaves the landmine in the package for OFE.

Related: `docs/INHERITED-DEBT.md` records the same class of problem in OFE
(unbounded ">=" resolutions and `latest` deps causing version drift).


## From live use, 2026-08-09 (all DONE unless marked)

Four defects found by Ajeesh using the app, in the order they surfaced. Each one
was hidden behind the previous one, which is why they arrived in a chain.

### E14-S6 The app could not see an enabled wallet extension - DONE

`ExtensionsProvider` created its `injectedWeb3` poller behind a ref guard set
once and never reset, with a cleanup that ran on every effect run. The second
run tore the interval down and did not rebuild it, so `extensionsStatus` stayed
empty for the session.

Two independent triggers: `React.StrictMode` (which fires before the first 500ms
tick, so nothing was ever detected), and `handleClearInterval` being a
dependency rebuilt whenever `extensionsStatus` changes - which would have killed
the poller in production too, right after the first successful detection.

Fixed at source and published as `@aksumite/react-providers@1.0.3`. **StrictMode
was left on deliberately:** it did not cause this, it exposed it, and the
production form ("the wallet list works once and then never again") is far
harder to find.

### E14-S7 Creating a trading account called the import path - DONE

See E12-S3. Every attempt failed with "No funding account linked to this trade
account", for everyone, always.

Three things fixed alongside it, all consequences of creation being a real
transaction rather than local key generation: it fired automatically on
selecting a funding account (an extrinsic that costs a fee must not be triggered
by tapping a list row); the copy said "No action needed" immediately before a
signature request; and MetaMask was offered when it could not work.

### E14-S8 MetaMask listed without the snap that makes it work - DONE

`polkadexSnapAvailable()` only checks that MetaMask exists and that
`wallet_getSnaps` responds - not that the Polkadex snap is among the results.
Selecting it hit the provider's `!exists` branch: no `enable` call, no accounts,
no error, and a user stranded on an empty "Choose account" screen.

`src/lib/connect/extensionList.ts` applies the provider's own precondition
before offering a wallet, names the missing snap rather than sending someone to
reinstall MetaMask, and shows real wallet names - nobody installed a thing
called "metamask-polkadot-snap".

### E14-S9 Accounts listed that this browser cannot sign with - DONE

Reported from real use: an account created in MM appeared in OFE, selected
cleanly, and failed at signing. The registration is on chain and readable
everywhere; the private key is in one browser only.

Three states now, never merged - `usable`, `elsewhere`, `unregistered` - and the
write paths check `wallet.getPair()` themselves rather than trusting that the UI
filtered the list, because `selectedAddresses.tradeAddress` persists across
sessions and can name an account this browser has never held.

**OFE has the same defect. Ajeesh is handling it in a separate task.**

### Still open from this batch

- **E12-S1** ✅ DONE 2026-09-15. cancel ALL now has a caller.
  `CancelAllOrdersButton` sits in the Trade open-orders panel, behind the same
  signing gate as single cancel and behind a confirmation that names the count
  and the market.

  **Scope was the risk, not the cancelling.** `useCancelAllOrders` takes
  `{ market }` - it is per-market, not global. A control labelled "Cancel all"
  beside a list showing several markets would cancel a subset and report
  success, leaving the user believing they are flat. `src/lib/orders/cancelAll.ts`
  computes what one call would really do and returns `ambiguous` when no single
  market is in view, which is why Activity does NOT get this button.
- **E14-S5** the `"latest"` keyring range - P2, unchanged.
- **E14-S1** replay masking - P1, unchanged and now more pressing, since the
  unlock modal puts a password field on screen during exactly the sessions
  replay captures.


## E15 - From the OFE testnet UX handover (read 2026-08-11)

Source: `UX-LEARNINGS-FROM-TESTNET.md`. Audited against MM rather than adopted
wholesale - four of its items MM already satisfies, one does not apply at all,
and its priority order changes for MM as a result.

### E15-S1 Upgrade to @aksumite/react-providers 1.0.4 - P0, DO FIRST

**MM is on 1.0.3 and 1.0.3 still has the crash from section 7.1.**

```js
const { injectedWeb3 } = window;   // dist/index.js:178, unguarded
```

`window.injectedWeb3` exists only once a Polkadot extension injects it. A user
with **MetaMask but no Polkadot extension** crashes on the first iteration of the
supported-extensions list - `ORDERBOOK-TESTNET-5`. It surfaces as an unhandled
rejection, not a render error, so no boundary catches it and the extension list
is permanently empty.

Verified 1.0.4 carries BOTH fixes, so this is a clean upgrade and not a choice
between them:

| | 1.0.3 | 1.0.4 |
|---|---|---|
| `detectionSettledRef` (the StrictMode poller fix) | 4 | 4 |
| `intervalInitialisedRef` (the old broken guard) | 0 | 0 |
| normalised `injectedWeb3` reads | 0 | 22 |
| unguarded `const { injectedWeb3 } = window` | 1 | 0 |

```
yarn upgrade @aksumite/react-providers
```

Note the handover says "Mitra uses `@mitrabook`". Not accurate: MM depends on
`@aksumite/react-providers` directly and gets `@mitrabook/react-hooks` only as a
transitive dependency.

### E15-S2 Port toastTitle - DONE 2026-08-11

Section 4.1. MM does not have the crash - `Providers.tsx` already coerces with
`String(title)` - but it has the rest of the defect. `String()` renders:

| input | MM shows the user |
|---|---|
| `undefined` | `undefined` |
| `null` | `null` |
| `{ code: 5 }` | `[object Object]` |
| `NaN` | `NaN` |
| `new Error("boom")` | `Error: boom` |

So a titleless failure produces a toast reading "undefined", the real rejection
reason is still destroyed, and nothing is reported. The handover's point is that
a silent guard fixes the crash and keeps the information loss: it must surface a
usable fallback AND report that the title was missing, so a titleless error
becomes a bug rather than a shrug.

Ported to `src/lib/notify/toastTitle.ts` with its 14 cases, copied rather than
rewritten - the value is the accumulated list of shapes that have actually turned
up in production, and a fresh implementation would rediscover them one incident
at a time.

All four notification entry points in `Providers.tsx` now go through one
`notify()` helper, which does both halves: renders something usable AND
`console.error`s the original value when the title was unusable, so a code path
producing titleless errors becomes a reported bug rather than a generic toast.

One extra fix fell out of it. The react-query `QueryCache.onError` was:

```ts
const message = error instanceof Error ? error.message : String(error ?? "");
if (message) toast.error(message);
```

That `if (message)` meant a rejection carrying nothing produced **no toast at
all** - a failed query indistinguishable from one that never ran. Same defect
family as the spinner that never resolves.

What changed on screen:

| value | before | after |
|---|---|---|
| `undefined` | `undefined` | `Something went wrong` |
| `null` | `null` | `Something went wrong` |
| `NaN` | `NaN` | `Something went wrong` |
| `{ code: 5 }` | `[object Object]` | `{"code":5}` |
| `Error("Order Rejected...")` | `Error: Order Rejected...` | `Order Rejected...` |
| `0` / `false` | `0` / `false` | `0` / `false` (kept) |

The last row is the point of not using a truthiness check.

### E15-S3 One amount validator, and stop coercing junk to zero - DONE 2026-08-14

Section 2.3 is live in MM at five sites:

```
src/pages/Bridge.tsx:78    parseFloat(amount) || 0
src/pages/Bridge.tsx:237   parseFloat(state.amount) || 0
src/pages/Trade.tsx:114    parseFloat(market?.last ?? "0") || 0
src/pages/Trade.tsx:115    parseFloat(amount) || 0
src/pages/Trade.tsx:354    parseFloat(price || "0") * parseFloat(amount || "0") || 0
```

`"abc"` becomes `0`, which then fails a minimum check and reports "Minimum
amount", sending the user to fix a number they never typed.

MM does **not** have the `.12` rejection bug from 1.3/2.1, because it uses bare
`parseFloat` rather than the broken `/^\d+(\.\d+)?$/`. That lowers 2.1's
urgency here and raises 2.3's - MM skipped the strict regex and went straight to
the silent-coercion failure instead.

Port `packages/core/src/validations/amountFormat.ts` with `amountValue()`, and
wire it - the handover flags that OFE exported and tested it without wiring it,
which is the failure mode to avoid repeating.

Note `Trade.tsx:114` is a different bug wearing the same clothes: `market?.last`
defaulting to `"0"` is the "unknown rendered as zero" error that
`tickerDisplay.ts` already fixed for display. The arithmetic still does it.

### E15-S4 The Sentry noise filter has no tests at all - P2

Section 8.2. `src/lib/sentry.ts` has `IGNORED_ERRORS` with an anchored
`/^Rejected$/` and a comment explaining why the anchor matters - and **no test
file**. So the anchor is an assertion nobody checks, and there is no over-match
guard listing errors that must never be swallowed.

OFE's version had the enkrypt crash in that must-report list before it ever
fired, which is the whole argument for the pattern.

*Done when:* `sentry.test.ts` exists, covers `isIgnoredMessage`, and includes a
must-never-swallow list.

### E15-S5 prepublishOnly on the aksumite packages - P2

Section 9.4, and I walked straight into the adjacent trap on 2026-08-09: I
published 1.0.3 by hand from a dirty working tree whose `dist/` contained only
`.d.ts` files and no JS. It only worked because the build was run first, by hand,
after I checked. A `prepublishOnly` clean rebuild makes a half-built tarball
impossible to publish regardless of what anyone types.

Belongs in `Aksum/aksumite-ts`, not here.

### Already satisfied, recorded so nobody redoes them

- **1.4, 1.5** zero vs unknown vs not-applicable - `src/lib/trading/tickerDisplay.ts`
  and `src/lib/lists/listState.ts`. Same three-state rule, reached independently.
- **1.6** answer the question next to the number - `src/lib/bridge/feeBreakdown.ts`
  groups costs by who pays and reports unquotable source gas as unquotable.
- **6.1** registration on chain, key in one browser -
  `src/lib/account/tradingAccounts.ts`, done 2026-08-09 from the same failure.
  **The handover independently reaches the same conclusion MM implemented: grey
  out and explain, do not filter, because filtering makes "does not exist" and
  "not usable here" identical.**
- **7.2** do not offer a wallet the browser lacks - `src/lib/connect/extensionList.ts`.
- **9.3** the Vite equivalent is solved: `src/config/envKeys.ts` aggregates into
  one `__MM_RUNTIME_CONFIG__` define with a build guard and a loud console error
  on an empty required key.

### Does not apply

- **3.2 breakpoint exclusivity**, the handover's number-one priority. MM has **no
  JavaScript breakpoints at all** - no `mobileView`/`tabletView`/`desktopView`,
  no `matchMedia`, no `innerWidth` reads. Layout is Tailwind classes, which are
  mutually exclusive by construction. The bug cannot occur here.

  **3.1 and 3.3 still apply.** Test at 1280x800 with browser chrome, and
  `Trade.tsx:454` has a `min-h-[160px]` to check against 3.3 - though it sits in
  a scrolling parent, not an `overflow-hidden` one, so it is likely benign.
- **3.4 persisted layouts** - MM has no resizable panel groups.

### Revised priority for MM

The handover's order assumes OFE's codebase. For MM:

1. **E15-S1** the 1.0.4 upgrade. One command, fixes a live crash on an ordinary
   wallet configuration.
2. **E15-S2** toastTitle. Compounding cost, as the handover says.
3. **E15-S3** the amount validator, specifically `amountValue()`.
4. **E15-S4** the noise-filter tests.
5. **E15-S5** publish guards, in the packages repo.


## E16 - The funds proposal, audited against MM (read 2026-08-14)

`docs/FUNDS-UX-PROPOSAL.md`. Written for OFE against Faraday's brief. Not a plan
of record for MM, and **awaiting a naming decision from Ajeesh before any of it
should be built.**

### What it changes about work already scheduled here

**E12-S16, the auto-swap launch gate, may not be needed.** Section 0.3 reads the
mainnet runtime as having replaced `pallet_asset_tx_payment` with
`pallet_asset_conversion_tx_payment`. MM's own `statics.ts` corroborates it: the
registered `assetId` type is `Option<...NativeOrWithId>`, which is the conversion
pallet's shape. If a USDT/PDEX pool exists, a new user pays fees in USDT and the
gas deadlock dissolves. See the correction in `INHERITED-DEBT.md` and Q1a/Q1b.

**The "1 PDEX to create a trading account" figure is wrong**, per section 0.2:
`register_user()` takes no deposit and checks no balance. The 1 PDEX is the
chain-wide existential deposit for holding a native balance. MM's connect copy
says "It costs a small network fee in PDEX", which is accurate as written - it is
a fee, not a deposit - but should not drift into calling it a cost of the account.

**The claim step is on WITHDRAW, not transfer** (section 0.1). MM's
`useWithdraw` path goes through `claimWithdraw`. Nothing in MM currently surfaces
that claim, so a withdrawal has an invisible second step.

### MM-specific findings from the audit

**MM does not have the naming inconsistency the proposal opens with.** "Main
account" appears nowhere in MM's UI - only "funding account", and only in
`ConnectWallet` and an error string. So section 1 is a rename OFE needs and MM
mostly already has. Worth keeping it that way.

**MM's routes are flat, not nested.** Current: `/deposit`, `/withdraw`,
`/transfer`, `/bridge`, `/swap`, `/balances`, `/activity`. The proposal wants
everything under `/wallet/*` with one navbar entry. That is a real restructure,
and the proposal's argument for it - routes are the information architecture, and
each action should be a bookmarkable URL rather than a modal - applies to MM
unchanged. MM is already route-based rather than modal-based, so it is closer to
the target than OFE is.

Note `/withdraw` currently renders the same `Deposit` component as `/deposit`,
which is a mode flag rather than a route. Under the proposal these become
genuinely separate flows with different steps.

**Section 10's edge cases: MM has done one of seven.** Number 1, the trading
account registered in another browser, is `tradingAccounts.ts`. Number 6, asset
decimals differing between chains, is a known live bug. The rest are undesigned.

### Not started, and deliberately

Nothing in section 2 onward should be built before:

1. **Ajeesh** agrees the naming table. The proposal is right that renaming later
   is the expensive kind of change.
2. **Tejas** answers Q1a/Q1b, which decide whether onboarding has three steps or
   four and whether any PDEX-seeding flow is needed at all.


## E16-S1 The route restructure, and the naming collision it exposed

**Decisions taken 2026-08-14 by Ajeesh:** the on-chain account is **Funding**,
and the `/wallet/*` restructure proceeds now.

### Done

- `src/lib/routes/wallet.ts` - one source of truth for every funds path, with
  legacy redirects that PRESERVE the query string, tested. There were ten
  hardcoded path strings across six files; a typo in one of those is a 404 a
  user finds, and MM has already shipped a dead nav link once (E13-S1).
- `/wallet` overview: Funding and Trading side by side, never tabs, with the
  arrow between them carrying Transfer. `src/lib/wallet/overview.ts` owns the
  totals and the hide-zero rule.
- Every old path redirects rather than 404s. Links were shared during testnet.
- `/balances` deleted; both balances are on `/wallet`, so a separate page would
  be a second answer to the same question.
- Nav collapsed: Markets, Trade, Wallet, Activity. Bridge moved inside Wallet.

A defect the tests caught in my own rule: `isZeroRow` first asked "is every
figure we have zero?" across all three columns, so a row with unknown balances
and a known `inOrders: 0` was HIDDEN. One zero, in the column that is not a
balance, deciding that an asset whose balances failed to load should disappear.
"Hide zero balances" had quietly become "hide balances we could not fetch".
Knowability now comes from the balance columns only.

### The collision, which needs a decision before the labels are trusted

**MM's "Deposit" is not a deposit.** `api.tx.ocex.deposit` moves assets from the
funding account on chain into the trading balance off chain. That is the internal
Funding -> Trading transfer. `useWithdraw` is the same move in reverse.

So today:

| MM screen | what it actually does |
|---|---|
| Deposit | Transfer, Funding to Trading |
| Withdraw | Transfer, Trading to Funding |
| Transfer | a stub whose copy says transfers are no longer needed |
| Bridge | the only real way assets arrive on Polkadex |

Under the naming just agreed this is worse than untidy, it is wrong in the
direction that loses money: a user who reads "Withdraw" as "send funds out of
Polkadex to my own wallet" and gets a move to their funding account will think
the withdrawal failed. And there is no screen at all for the thing a CEX user
means by Deposit.

**Proposed, not yet done:**

- `/wallet/transfer` becomes the real bidirectional form, absorbing what
  Deposit and Withdraw do today, with `?direction=` honoured.
- `/wallet/deposit` becomes the proposal's section 4 question - "where are your
  funds now?" - routing to the bridge for anything off-chain, and showing the
  funding address for anything already on Polkadex.
- `/wallet/withdraw` becomes a real withdrawal to an external address, which is
  where the `claimWithdraw` second step from proposal 0.1 must be surfaced.

Until then the routes exist and the labels lie. **I have not renamed the screens
yet**, because renaming without rebuilding would put "Transfer" on a page that
sends funds off the exchange, which is the same error pointed the other way.

*Blocks nothing else; needs one decision on whether to rebuild those three
screens now or after Tejas answers Q1a/Q1b.*


## E17 - New entries in the UX learnings (re-read 2026-08-14, 581 -> 919 lines)

The document is maintained by the OFE task and grows. Fifteen new rules since the
version first handed over. Audited against MM; only the hits are listed.

### E17-S1 5.9 two navigations that disagree - DONE, and it was mine

MM had `NAV` in `Header.tsx` and `MOBILE_NAV` in `AppShell.tsx`: four items
against six, in different orders, so which product you saw depended on your
window width. **I made it worse an hour before reading the rule** - restructuring
the routes, I edited both arrays by hand and left them disagreeing in new ways.
Hand-maintaining two lists is not a discipline that survives an afternoon.

Now one array in `src/lib/routes/nav.ts`, with `mobileOnly` as the single
declared axis of difference. Five tests, including "every desktop item is on
mobile too" and "no nav entry points at a path that only redirects".

Renamed `AppShell`'s drawer boolean from `mobileNav` to `drawerOpen` on the way
through - it collided with the import, and a boolean named for the thing it
gates rather than its state is why.

### E17-S2 4.5 a two-way branch over a three-way state - DONE 2026-08-14

The case: `{connected ? "Connected" : "Connecting"}` over a provider with three
states, so "still trying" and "gave up sixty seconds ago" both rendered as
Connecting. A spinner asks for patience when patience will not help.

**MM must be checked for this.** `useNativeApi` and the orderbook service
provider now both have an error state (E11-S7 added one), so any two-way ternary
over them has the same defect. The handover's second half applies too: fix the
surface the affected users can actually see. Its Sentry events were all iOS,
because the footer is only `fixed bottom-0` on desktop.

**MM's version was worse than OFE's.** OFE at least had a footer, wrong on two
counts but present. MM rendered the chain connection **nowhere at all**. Its
reducer produces the identical `{ connected: false, connecting: false }` on
`NATIVEAPI_CONNECT_ERROR` and no component read it - so a user whose node was
unreachable saw a normal-looking app, pressed Buy, and got "You are not connected
to blockchain" as a toast. They discovered at the moment of committing money what
the app had known for a minute.

Ported `apiConnectionStatus.ts` to `src/lib/chain/connectionStatus.ts` with one
addition, `shouldWarnAboutConnection`: warn on unavailable, never on connecting.
A banner that appears on every page load is one people stop seeing, and then it
is missing on the load that matters. That is the same argument as reserving the
danger colour, applied to whether the thing appears at all.

`ConnectionBanner` sits at the top of the shell, in normal flow, on every
viewport - which is the half of 4.5 that nobody was reporting. OFE's footer was
only `fixed bottom-0` on desktop, so on a phone it sat at the end of the document
and a trading user never scrolled to it. Every Sentry occurrence was iOS. Fixing
the wording without moving the surface would have fixed the visible half only.

The copy answers a trader's actual first question - are my resting orders at
risk - rather than describing the socket. They are not: orders live on the
exchange, not in the tab.

### E17-S3 5.8 do not hide what the user cannot use yet - PARTIAL

Three treatments, chosen by what is true:

| situation | treatment |
|---|---|
| not available yet | show it, explain what is coming |
| available but blocked on a prior step | show it enabled, and make it PERFORM that step |
| cannot ever work here | remove it, do not disable it |

MM got the first right by accident this week: the MetaMask row is shown, disabled,
with "Needs the Polkadex snap installed in MetaMask". Correct, because it can work
once the snap is installed.

The middle row is the one MM has not applied. Worth auditing every `disabled`
button whose tooltip states a requirement - "Select a token" should open the token
dropdown rather than explaining that a token is needed.

### E17-S4 5.10 a reference lookup must not cost the user their session - P2

Legal and help links that navigate in place unmount a client-rendered trading
app: coming back re-runs market fetches, reopens websockets and rebuilds the
chart. Classify each link as a destination or a reference lookup; a reference
lookup opens in a new tab even when the route is internal. The test is whether
the user intends to come back.

MM is a Vite SPA with an expensive mount, so this applies unchanged.

### E17-S5 7.3 the allowlist is checked against the page URL - CHANGES A "NEEDS AJEESH" ITEM

**This entry replaces an earlier version that the handover itself marks as
wrong**, which is worth noting: the earlier version was a guess dressed as a
finding.

The value Reown checks is `window.location.href`, which varies per route, so it
cannot be enumerated in an allowlist. AD-12 has been sitting in "Needs Ajeesh" as
"register MM's origin on the Reown allowlist" - that framing may be wrong in the
same way. Read the full entry before acting on AD-12.

### E17-S6 8.4 failures that produce no exception - P3

"I cannot tick the checkbox" throws nothing, so telemetry is blind by
construction. For any control that blocks progress, ask what it looks like in
Sentry when it fails to respond; if the answer is "nothing", add an explicit
signal, carrying one discriminating field, reported once per stall rather than
once per render.

MM's blocking controls: the connect modal, the unlock modal, the order form.

### Not applicable or already satisfied

- **1.7, 1.8, 3.5, 3.6, 9.5, 9.6** - reviewed, no MM instance found. 3.5 and 3.6
  concern floating overlays and breakpoint bands; MM has no JS breakpoints
  (see E15) and no floating overlay beyond the toast layer.


## E15-S3 close-out, 2026-08-14

Ported `amountFormat.ts` verbatim from OFE and added MM's missing half.

**The handover's warning came true one level down.** It records that OFE
exported and tested `amountValue()` without wiring it into its schemas. Wiring
it here, the Pro order form computed both a price problem and an amount problem
and rendered NEITHER - the message existed and had nowhere to go. `LabeledInput`
now carries a `problem` slot, so a caller that computes one cannot forget to
show it.

**A factual correction to the OFE original.** Its comment says full-width digits
are "which Number() DOES accept (Number('１２') === 12)". Verified: it is `NaN`,
and so is `parseFloat`. The rejection is right; the stated reason was wrong, and
a wrong reason is worse than none - it implies this check prevents a silent
reinterpretation when the real hazard is an unhandled NaN. Corrected in MM's copy
with the divergence noted in place. **Worth fixing in OFE's copy too.**

**MM never had the `.12` bug** because it never used that regex. It had the other
half at five sites: `parseFloat(x) || 0` turning junk into a valid-looking zero.
On the bridge that meant a silently disabled button with no explanation, which is
the same dead end as a wrong message with less information in it.

Two things fixed on the way through that were not strictly this item:

- `parseFloat(market?.last ?? "0") || 0` in the trade form - the
  "unknown as zero" defect surviving in arithmetic after `tickerDisplay.ts`
  fixed it for display. An absent last price now suppresses the estimated cost
  rather than showing "0 USDT" beside "Est. cost", which reads as a fact about
  the market.
- The Simple form's submit button was gated on `!amt`, so `0` and `"abc"` were
  indistinguishable. It now uses `canSubmitAmount`.

`canSubmitAmount` is deliberately not `!describeAmountProblem(...)`: an empty
field has no problem to describe and is still not submittable. Deriving one from
the other is how an empty form gets a live submit button.


## E12-S16 re-specified, 2026-08-15, on Tejas's answers

**Q1a came back No: there is no USDT/PDEX conversion pool.** So fees cannot be
paid in a bridged asset, the deadlock is real, and this stays a launch gate. The
optimistic reading in `INHERITED-DEBT.md` is now closed out - the mechanism is
live in the runtime, but with nothing to swap against it cannot fire.

**The design is no longer auto-swap.** Ajeesh specified the mechanism:

> "To avoid exploit, bridged transactions for newly created wallets can be
> seeded with minimum pdex."

That is chain-side or relayer-side, not frontend. It replaces the "convert a
slice of the incoming transfer into PDEX" flow, which was always the worse
option: it silently changes the composition of someone's deposit, and the
handover is explicit that a silent conversion in a financial product destroys
trust.

### What the frontend now owes

- **E12-S16a** Detect the seeded state and say so plainly. A first-time user
  should see that their account was given a small amount of PDEX for network
  fees, at the moment it happens, not discover an unexplained balance. Silence
  about money appearing is its own problem.
- **E12-S16b** Handle the case the seed does NOT cover. The seed is "minimum
  PDEX"; a user who then does several extrinsics can still run out. Detect
  before the button, not after the signature - `FUNDS-UX-PROPOSAL.md` section 10
  edge case 4.
- **E12-S16c** The bridge fee panel currently states the deadlock honestly
  because there was no way out. Once seeding lands, that copy becomes wrong in
  the other direction and must be rewritten to describe what actually happens.

### What is NOT owed, and should be deleted from the plan

The auto-swap itself. No slice of an incoming transfer gets converted by the
frontend.

### Blocked on

The seeding being built and deployed. Until then the honest copy stays.

## E12-S3 unblocked, 2026-08-15

D-1 and D-2 are answered from source:

- `register_main_account` and `add_proxy_account` take **no deposit** - `ensure!`
  checks only. The "1 PDEX to create a trading account" figure was always
  `ExistentialDeposit`, a chain-wide rule about holding a native balance.
- **`ProxyLimit` is 3.** The max-3 rule is confirmed, not assumed.
- `Utility` is in the runtime, so `utility.batchAll` can carry registration plus
  a transfer in one signature.

So the remove and max-3 halves of E12-S3 can be built. The one-signature setup
depends on there being PDEX to transfer, which depends on seeding.

## E15-S3a Leave the fee-token plumbing commented - decided

Six `assetId` sites in `writeStrategy.ts` pass a plain string where the live
extension expects `Option<NativeOrWithId>`. The shape is wrong AND there is no
pool, so correcting it achieves nothing. My note of 2026-08-14 calling it "a
frontend bug we can fix" was half right and is corrected in
`QUESTIONS-FOR-TEJAS.md`.

Still do not delete it: if a pool is ever created, the shape fix plus
uncommenting is the whole feature.

## E17-S7 Confirm asset sufficiency with Tejas - P2, still open

`MaxConsumers` is `ConstU32<16>` in the live runtime, not 64. `pallet_assets` is
configured with `AssetAccountDeposit = DOLLARS`, so holding a **non-sufficient**
asset costs either that deposit or a consumer reference. Sufficiency is set per
asset at creation and is not visible in runtime config.

**The one question the codebase cannot answer:** were the bridged assets created
as sufficient? If not, 16 caps how many assets a user can hold - shared with
every other consumer - and that is a constraint on MM's launch asset list rather
than a runtime detail.


## E17-S8 The wallet SDK was building a hidden iframe on every page - DONE 2026-08-15

New entry 7.4 in the learnings, read before starting this task. **MM had the
defect exactly, same library and same version.**

`@web3modal/wagmi` 5.1.11's `defaultConfig` takes `auth = {}` and merges it over:

```js
const defaultAuth = {
  email: true,
  socials: ['google','x','discord','farcaster','github','apple','facebook'],
};
if (mergedAuth.email || mergedAuth.socials?.length) {
  connectors.push(authConnector({ ... }));   // -> W3mFrameProvider
}
```

Verified in MM's own `node_modules`. MM passed no `auth` key, so it inherited
email login, seven social providers, a third-party analytics agent inside the
frame and a `magic.js` bundle - on every page, including the trading screen.

The reported symptom in OFE was an intermittent Chrome "Page Unresponsive" that
cost three wrong explanations. The frozen thread was not Main; it was
`w3m-secure-iframe` from `secure.walletconnect.org`, spinning on the stream of
window messages MetaMask's content script emits.

**Fixed** with `auth: { email: false, socials: [] }`. Both halves matter - the
guard is `||`, so disabling one alone leaves the connector built. That is exactly
the kind of condition that looks redundant in review.

`src/config/walletAuthPolicy.ts` transcribes the library's guard and its defaults,
and the test runs MM's values through **the library's own expression** rather
than asserting that we wrote what we wrote. It also asserts the defaults DO build
the connector, so if a version bump makes the policy moot that fails locally
rather than silently.

MM was already passing `enableAnalytics: false` to `createWeb3Modal`, so that
half was covered.

**Worth noting what made this findable:** it was invisible by construction. The
setting was absent from our config, so no code review could have seen it. The
only reason MM is fixed is that someone else hit it in a different codebase and
wrote down the mechanism.


## E12-S4 export - DONE 2026-08-15. Import still partial.

**This closes a dead end I created.** MM shipped a message telling a user whose
key is in another browser to bring a backup here, while offering no way to
produce one. Export existed in the data layer and was reachable from nothing.

**And the message named the wrong artifact.** It said "Import its recovery phrase
here". A recovery phrase cannot be recovered from a keyring pair - it is
generated once, shown once on the creation screen, and gone. Anyone who dismissed
that screen had no phrase and never would. The artifact that travels is the
encrypted JSON from `pair.toJson(password)`.

Both the signing gate and the account list now say: export a backup file in the
browser that created it, then import it here - with the phrase as the
conditional path it actually is. The wording lives in `src/lib/account/backup.ts`
beside the rule about which artifacts exist.

`/wallet/accounts` lists all three states and offers Back up only for accounts
whose key is here, because the file cannot be produced for the others.

**A swallowed failure fixed on the way.** The provider's `onExportTradeAccount`
wraps its whole body in `catch (error) { console.log("error", error) }`, so a
wrong password produced no file, no message and no clue - a button that appeared
broken rather than a password that was rejected. The page unlocks first so the
failure surfaces somewhere it can be shown, and `describeExportError` turns the
keyring's decode message into the one thing it can mean.

### JSON import - DONE 2026-08-15

The other half. Without it the export produced a file nobody could load, which
is worse than no export at all: it looks like a custody escape hatch and is not
one.

`useImportProxyAccount` reports every failure as `console.log("Error", e)`, so
four different problems arrived as the same nothing:

| what happened | what the user should do |
|---|---|
| not JSON | you picked the wrong file |
| JSON, wrong shape | this is a file, but not a trading-account backup |
| right file, wrong password | the file is fine, the password is not |
| already imported | nothing, and nothing is wrong |

The last one is the reason this matters most: collapsed into silence it looks
identical to a wrong password, and sends someone hunting for a password that was
never the problem. `importBackup.ts` separates all four and
`alreadyImported` is checked BEFORE attempting, because re-importing is not an
error.

The shape check is deliberately loose about `encoding` internals and strict only
about `address` and `encoded`. Keyring versions differ, and rejecting a file that
would have imported fine costs someone their account - the wrong direction to be
wrong in.

### E12-S3 remove and the max-3 rule - DONE 2026-08-15

**"Remove" is two operations and they must never share a button.**

| | from this browser | from the exchange |
|---|---|---|
| what it does | deletes the key here | `ocex.removeProxyAccount` |
| blast radius | this browser | every browser, forever |
| other browsers | keep working | stop working |
| slot freed | no | yes |
| cost | nothing | a network fee in PDEX |
| recoverable | only from a backup | not at all |

A user who clicks Remove meaning the first and gets the second has lost the
account everywhere, permanently, having been given no reason to think that was
on the table. So they are separately labelled, separately confirmed, and the
on-chain one states its consequence before it happens.

`onRemoveTradingAccountFromChain` was already built AND already published by the
provider - I added a duplicate declaration before checking, and tsc caught it.
The reason it was unreachable was simply that no screen called it, so the max-3
limit had no remedy: a user could delete a key locally forever and never free a
slot.

**Friction is proportional.** A typed REMOVE is required only where the action
cannot be undone. Asking every time teaches people to type it without reading,
at which point it protects nothing.

`hasBackup` is passed as `false` deliberately. We cannot know whether the user
saved a file, and softening an irreversible warning on the strength of a guess
is the wrong way to be wrong.

The slot count is shown always rather than only when full - someone about to
create their third account benefits more from knowing than someone who already
cannot.
- **Remove**, and the max-3 rule - now confirmed at `ProxyLimit = 3` from the
  runtime. E12-S3.


## E14-S1 close-out, 2026-08-15

**The answer was the less alarming of the two possible readings, and still worth
fixing.** Verified in the installed `@sentry/replay`, constructor of
`class Replay`:

```
maskAllText = true,
maskAllInputs = true,
blockAllMedia = true,
```

All three were already the defaults. So the single flag `sentry.ts` passed,
`blockAllMedia: true`, was a **no-op** - and that is what made the configuration
look deliberate while the comment beside it claimed the opposite of what shipped.

Nothing was over-collected. What was wrong was the promise: the comment said
replays would show "the market, the amounts and the addresses on screen", so
someone would have opened one mid-incident and found a grey rectangle. A stated
capability that does not exist costs an hour at the worst possible moment.

**Masking stays on, and is now a decision.** Three screens put a trading-key
password on screen - the unlock modal, the backup export, the backup import -
and replay captures precisely the sessions where something went wrong. Unmasking
text on a self-custodial exchange would also record wallet addresses, balances
and order sizes.

The cost is accepted knowingly and written down: replays answer "what did they
click", not "what did they type or see".

`src/lib/sentryReplayPolicy.ts` holds the values with the reason for each, and
the test asserts them against the SDK's defaults. Not redundant - a default
flipping from mask to unmask is exactly the kind of change that ships in a patch
release, and we want to learn about it locally rather than from a replay.

`replayExpectation()` derives the description from the policy rather than
restating it in prose, because a comment written twice is how the original
contradiction happened.


## E17-S9 7.4a - not applicable to MM, and worth keeping it that way - P3

MM has no `react-resizable-panels`, so the capture-phase listener half cannot
occur. MM's `Modal` is a plain `fixed inset-0` div with a z-index, not
`<dialog>` + `showModal()`, so it is not in the browser top layer and remains
visible to any library that reasons about stacking order.

**Recorded as a do-not-adopt.** The document is explicit that the native
`<dialog>` rewrite in 7.4 is what created 7.4a - escaping one library's pointer
bookkeeping put the same component inside another's blind spot. `showModal()` is
otherwise attractive (real focus trap, real `::backdrop`, inertness), and someone
will propose it for MM's Modal at some point. Before that lands, list what else
on the page does pointer hit-testing at the document root.

Today the answer for MM is "nothing", which is exactly why the change would look
safe.


## E16-S1 closed, 2026-08-15: the naming collision is gone

Tejas's answers removed the gate on this, so the three screens are rebuilt.

**What was wrong.** `/deposit` and `/withdraw` rendered the same component, and
that component performed `ocex.deposit` / `useWithdraw` - the internal
funding-to-trading transfer. So "Deposit" moved money already on Polkadex,
"Withdraw" moved it two inches back, `/transfer` was a stub saying the step was
unnecessary, and no screen existed for what an exchange user means by either
word.

On a self-custodial exchange, "Withdraw" meaning "moved it sideways" is the
failure that makes someone believe their money left and never arrived.

**Now:**

| route | what it does |
|---|---|
| `/wallet/transfer` | the real bidirectional funding <-> trading form |
| `/wallet/deposit` | "where are your funds now?" - bridge, or the funding address |
| `/wallet/withdraw` | the two steps in order: move to funding, then bridge out |

The deposit screen asks where the funds are rather than asking the user to
classify the operation, per funds proposal section 4 - classifying it requires
understanding the distinction we are trying to spare them.

The withdraw screen states both steps in order because doing them backwards
fails with an error about a balance the user believes they have.

**Carried forward correctly:** the unlock gate moved with the operation it
guards. Funding to trading is signed by the extension and can never be locked;
trading to funding signs with the local key and can. `Deposit.gate.test.tsx` was
deleted and replaced by `Transfer.gate.test.tsx`, because it was testing a form
that no longer exists on that route.

**A bug I introduced and caught before it shipped:** the first version passed
`account: undefined` to `useDeposit`, which signs with the EXTENSION account.
That would have thrown at signing time - after the user committed. Now taken
from `selectedWallet`, and its absence is checked before the button rather than
at the signature.

### The happy path is now continuous

connect, create a trading account, bridge funds in, move them to trading, place
an order, see it, cancel it, move back to funding, bridge out. Every step has a
screen, and every screen is named for what it does.


## E17-S10 7.3a Keep the wallet stack off the trading screen - DONE 2026-08-15

New entry, read before this task. **MM had the decision half and not the
mechanism half, which is the half that does the work.**

`BridgeWalletProvider` is already mounted inside the Bridge page rather than at
the root, so MM never had OFE's root-mounting problem. But `App.tsx` imported
Bridge and Swap statically, and a static import lands in the shared bundle
whether or not the component renders. So `/trading` was downloading and parsing
wagmi, `@web3modal`, the Coinbase SDK and the WalletConnect core on every visit
while using none of them.

`lazy()` plus a dynamic import puts them in their own chunk. The Next equivalent
in the handover is `next/dynamic` with `ssr: false`; this is the Vite one.

Verified the split is real rather than assumed: `config/wagmi.ts` is imported
only by `Web3ModalProvider.tsx` and `Bridge.tsx`, both now inside the chunk, and
none of Trade, Markets, Header or ConnectWallet touches wagmi.

**One Suspense boundary around the routes, not one per lazy route.** Four call
sites is four chances to forget, and the fallback is identical in every case.
The fallback is `null` rather than a spinner: these chunks are small and local,
and a spinner that flashes for 80ms reads as jank rather than progress.

### `scripts/check-bundle-scope.sh`

The regression this prevents is invisible. One ordinary
`import { useAccount } from "wagmi"` in a shared component puts the whole stack
back on the critical path, nothing fails, and the app just starts slower for
everyone - a change no test can feel and no reviewer will see. The guard fails
the build instead, and its message says not to widen the allowlist to make it
pass. Verified with a planted import that it actually bites.


## E17-S11 5.11 Name the constraint that bound - DONE 2026-08-15

New entry, and it landed on the transfer form I had built an hour earlier.

**The form was wrong in the way 5.11 describes, inverted.** It checked only
`amount > balance`, so it would have let someone move their entire funding
balance - leaving nothing for the fee, and on PDEX nothing for the 1 PDEX the
chain requires an account to hold. The chain would then reject it, or reap the
account. MM's core has existential-deposit validation and **no MM screen used
it**.

`src/lib/wallet/capacity.ts` owns the rule now, and follows all three of 5.11's:

**First rule - name the constraint that actually bound.** OFE's version said
"your balance is not enough to pay the fee" to a user holding exactly 1 PDEX,
where the fee was 0.0128 and easily payable. What they could not do was keep the
ED. MM's message names the ED, gives the fee separately, and states the figure
that would work: "Add about X PDEX to move any."

**Second rule - validate at the input.** The message appears above the amount
field, before anything is typed. The form knows enough to say "you cannot move
anything" from the moment an asset is chosen.

**Third rule - one home.** Max fills the CAPACITY, not the balance. A Max button
that filled the raw balance would produce an amount the form then rejects, which
reads as the app arguing with itself - the same shape as OFE's two components
enforcing two versions of one fee.

### Two things stated rather than hidden

The fee is a conservative constant, `FEE_ESTIMATE_PDEX = 0.02`, because MM has no
fee-quoting path on this screen. That is safe only while it exceeds the real fee,
and it can only ever understate how much is movable. The coupling is written where
the constant is used.

Both directions are assumed to draw their fee from the funding account's PDEX,
since the trading key signs as a proxy for it. If that is wrong for the
trading-to-funding leg, this module is the only place to change - flagged in its
header rather than buried.

### The product half MM cannot fix

5.11 ends with it and it applies here: if a new account arrives holding exactly
ED, it can move nothing. The frontend can only phrase that honestly. This is the
same deadlock as D-7, and the seeding Ajeesh specified has to exceed
ED + fees by something tradable, not just reach ED.


## E17-S12 7.7 and 7.8 - two live bridge bugs - DONE 2026-08-15

Both were in the happy path, found by reading the new entries rather than by
testing.

### 7.7 Max produced an amount that passed validation and failed on chain

`Bridge.tsx` had `onClick={() => setAmount(String(balance))}` and a check of
`amount > balance`. When the bridged asset IS the gas currency those are the
same balance, so pressing Max filled the whole thing, passed the check, and then
failed on chain for insufficient gas.

It survived because the code was written for the USDC route, where the bridged
asset and the gas currency differ and the omission is invisible. The handover
records the identical failure in OFE.

Max now fills `bridgeCapacity`, and submission is gated on it. Same shape as the
Max fix on the transfer form: a button that fills a figure the form then rejects
is the app arguing with itself.

### 7.7's other half, kept apart deliberately

The rule also governs a "left after" figure: subtract what LEAVES, not the
reserve that STAYS. OFE computed `balance - fee - existential` and omitted the
amount - two errors pointing opposite ways that partly cancelled, which is why
it passed review and needed two reports.

MM shows no remaining-balance line today, so it does not have that half. But
`remainingAfter()` exists beside the capacity functions with a header saying it
must NOT be derived from them, because the obvious future move is to reuse one
for both and that is precisely the bug.

### A defect the tests caught in my own rounding

`Math.floor(n * 1e8) / 1e8` is the right direction - overstating a maximum by one
unit produces an amount the chain rejects - but it is wrong by a unit downwards.
`0.148 - 0.004` is `0.14399999999999998`, so flooring gave `0.14399999`: a unit
short, and a Max button showing that reads as broken. A `1e-6` tolerance absorbs
the noise without being able to lift a genuine value across a boundary.

### 7.8 The bridge did not name the second hop

The success note said funds "reflect in your Polkadex balance", which implied
they would be tradable. They are not: bridging lands funds in the funding
account, and moving to trading is a separate extrinsic. The handover records two
testers filing exactly that gap as a bug - "bridged WETH did not auto-move to
Trading" - and both were correct observations of intended behaviour.

Now: "Arrives in your funding account... To trade with it, move it to your
trading balance."

### Still open from this batch

- **7.8's second half**: OCEX deposits in transaction history have no
  `refetchInterval` while withdrawals poll every 30s, so a deposit that settles
  while the page is open never appears until remount. Not yet checked in MM.
- **7.2a, 7.2b, 7.2c, 7.2d, 7.6, 8.0** - read, not yet audited against MM. 7.6
  (naming the destination against the account the user believes they are using)
  is the one most likely to be live here.


## Self-review of 2026-08-15's work, and what it found

Standing instruction: review the work after completion. Three findings, one a
real bug.

### E17-S12a The relayer fee is not gas - FIXED

`bridgeCapacity` was being called with `gas: amt * relayerRate`. That is the
RELAYER FEE, and `feeBreakdown.ts` - a file in this repo, written days earlier -
already records it as `payer: "from-the-amount"`: deducted from what the user
receives, not from the balance that pays gas.

So the reserve double-counted a cost that leaves elsewhere, and said nothing
about the constraint that actually binds. Source-chain gas is genuinely
unquotable from that screen, which is the position `gasReadiness()` already
takes.

Worse, my "fix" for the native case then returned the full balance when gas was
null - the exact bug 7.7 describes, reintroduced one function deeper. Now:
unquotable gas on the gas currency yields **no maximum**, Max is disabled, and
the reason is stated. Offering a figure known to be wrong is worse than offering
none.

### E17-S13 Use the real fee quote in the transfer form - ✅ DONE 2026-09-15

I hardcoded `FEE_ESTIMATE_PDEX = 0.02`. That is the same number and the same
mistake as 5.11's third rule, which I had read an hour before writing it.

Tolerable for now for two reasons, neither of which makes it right: only one
component reads it, so there is nothing to disagree with yet; and it is
conservative, so it can only understate capacity. **If the real fee ever exceeds
it, the error reverses and it starts overstating.**

**Done.** `useTransactionFee` prices the real `ocex.deposit` extrinsic, built
unsigned by `src/lib/wallet/depositExtrinsic.ts` so pricing does not raise a
signature prompt. When there is no quote the fee is `null`, not a fallback: the
type on `transferCapacity` changed from `number` to `number | null`, and null
means no maximum is offered rather than a maximum computed from zero.

**A second bug found while doing it, bigger than the story.** The 0.02 was
charged in BOTH directions. Only funding -> trading is a transaction;
`useWithdraw` signs a payload and posts it to the engine over GraphQL, with no
`api.tx` and no `signAndSend` anywhere in the path. Trading -> funding was
reserving a chain fee nobody charges, so a user could move less out than they
actually could. `transferFee` in `feeQuote.ts` owns the asymmetry.

**Follow-up, not done here:** withdrawn funds are released with
`ocex.claimWithdraw`, which IS an extrinsic and does cost a fee, so emptying a
trading balance still needs PDEX in funding LATER. That belongs to the
ready-to-claim screen (E5-S6). Charging it on this form would name the wrong
step, which is the mistake 5.11 is about.

MM can quote it - `useTransactionFee` takes an `extrinsicFn` and prices the real
extrinsic. Wiring it means building the ocex extrinsic in the form purely to
price it, which is a real change to a money path, so it is a task rather than a
rushed edit at the end of a session.

### E13-S4 is further behind than the count suggests

Seven component test files exist. Eight screens have none, including all three
built or rewritten today: `Wallet`, `TradingAccounts`, and `Deposit`. Deleting
`Deposit.gate.test.tsx` was right - it tested a form that had moved to
`/wallet/transfer` - but nothing replaced its coverage of the Deposit route.

The logic under those screens is tested; the wiring is not. Every defect a user
has reported in MM was in wiring.


## E18 Rebrand to the third name - 2026-09-14

Decisions from Ajeesh: clean break from the Kylix family, one-word wordmark, and
four mark candidates to choose from.

**The rename itself cost one file plus tokens**, which is the whole argument for
`brand.ts`. What took the time was everything the rename exposed.

### What it exposed

- **The light theme's P&L colours were failing WCAG.** `--up` and `--down` were
  defined once at `:root` and never overridden for light, so on white they
  measured 2.40 and 3.53 against a 4.5 floor. Every price change on that theme
  had been failing since the theme was added, unreported. Fixed with the same
  hues darkened. Recorded as learnings 3.7.
- **The primary button would have shipped unreadable.** `text-white bg-accent`
  is 2.22 on gold. Caught in self-review, not by the type checker or any test -
  nothing in the codebase can tell that a colour pair is illegible.
- **Two guards were blind to new files.** `check-brand` and `check-dashes` used
  `git ls-files`, so a violation in an untracked file passed. Found by planting
  one. That is the case that matters: a developer adds a file, runs preflight,
  is told it is clean, commits. Recorded as learnings 9.7.
- **`titleTemplate` kept the old name** after `name` was updated, so every
  browser tab would have said the previous brand. Caught by a test asserting the
  two agree. Both now derive from one constant.
- **The brand guard caught four of my own literals**, three in comments I had
  just written and one in the test file explaining why not to write literals.

### Colour, decided on numbers

Gold `#e0a32e`. Hue separation: 117 degrees from up-green, 133 from Kylix mint,
166 from the indigo it replaces. Violet was the alternative and lost at 25
degrees from the old indigo - a revision of the brand being replaced, not a break
from it - and it fails contrast on our own surfaces at 4.38.

Full table with every ratio in `docs/BRAND.md`.

### The mark

Four candidates ship in `Logo.tsx`; `ACTIVE_MARK` selects. Default is **depth-m**,
the only one that is both a letterform for the name and a true picture of an
order book - depth falls to the spread and rises on both sides.

**Awaiting Ajeesh's choice.** Switching is one line, not a redraw.

### Not done

- `index.html` carries a deliberately generic title, set at runtime. Correct as
  is, but there is no `theme-color` meta, so mobile browser chrome does not pick
  up the brand.
- No visual regression check exists, which is why the unreadable button needed a
  human-style review to find. Every automated gate passed with it in place.


## E18a Accent reconsidered - steel on a cool foundation, 2026-09-14

Gold was rejected on taste. Two corrections from Ajeesh came with it: **Kylix is
a partner, not a parent brand**, so nothing here is constrained by its palette -
and the foundation was to change too, not just the accent.

Dropping the Kylix constraint reopened the cool half of the wheel, which is where
sky and steel had been disqualified. That is the whole reason the second pass
found a better answer than the first: the first was solving a harder problem than
the real one.

**Steel `#7dd3fc` / `#075985`**, and it beats gold on every measurement:
10.71 against 8.34 on the dark surface, 7.56 against 5.93 on light.

Rejected on numbers, not taste:

- **Cyan** at 31 degrees from up-green - the tightest gap available to a colour
  that has to coexist with "up", and it narrows further for a colourblind trader.
- **Violet** at 21 degrees from the old indigo, which is a revision of the brand
  being replaced rather than a replacement for it.

The foundation is now cool rather than neutral near-black. A warm base under a
cool accent makes the accent read as an intrusion.

### A second contrast defect, found while fixing the first

`[data-updown="redup"]` was one block carrying the dark theme's values. A
light-theme user who flipped the P&L convention got the dark pair back - exactly
the failure fixed in E18, restored through a setting almost nobody turns on.

Two themes times two conventions is four states; the stylesheet described three.
No test and no screenshot could have reached it, because it needs two non-default
settings at once. Recorded as learnings 3.8.


## E19 The site at the new domain - 2026-09-14

There is no separate marketing site; the app IS the site (AD-15). So this was
finishing the rebrand across every surface a domain change touches, and the
interesting part is what that surfaced.

### The favicon was two brands out of date

A purple gradient square containing a "P". It had survived DexiFi to Mitra
Markets AND Mitra Markets to the current name, because `check-brand.sh` greps
for the NAME and a logo is path data and hex codes. The one file every visitor
sees was the one file the guard could not inspect.

`scripts/check-brand-assets.sh` is the other half: it asserts the artwork
CONTAINS the current name and accent, reading both from their single sources so
it does not become a third place a rename edits. Verified by planting a stale
accent. Recorded as learnings 5.12.

**The general rule is worth keeping**: anything excluded from a guard for a good
reason needs a different guard. A list of exclusions is a list of things nothing
is checking.

### The site had no share metadata at all

`index.html` carried a comment saying Vite "cannot read TS at HTML transform
time", so the title and description were set in `main.tsx`. The reasoning was
sound and **the constraint was false** - `vite.config.ts` already imports
`./src/config/envKeys`, which is TypeScript.

Crawlers do not run JavaScript, so the page had no Open Graph tags, no
description and no image. Sharing the product anywhere produced a bare URL.

`scripts/viteBrandHtml.ts` injects title, description, canonical and the full
OG/Twitter set from `brand.ts` at build time, and **throws on an unreplaced
placeholder** - a build that succeeds with a card reading `%BRAND_NAME%` is the
failure this prevents, and nobody checks a preview after a rename. The manifest
is generated the same way rather than committed, because `public/` is not
scanned by the brand guard and a committed one would be a silent second source.

Recorded as learnings 9.8.

### Two smaller things, both on the critical path

- **Inter was loaded render-blocking and used by nothing.** `index.css` and
  `tailwind.config.ts` both set IBM Plex. A font request on every page load for
  a typeface the app never renders.
- **IBM Plex was an `@import` inside the CSS**, which is a chained request: fetch
  the stylesheet, parse it, then discover the font. Now a `<link>` in the head,
  where the preload scanner finds it immediately. The preconnects were already
  there pointing at it.

### Also done

`theme-color` per colour scheme, `robots.txt`, canonical, apple-touch-icon
reference, and nginx `server_name` set to the live host.

### NOT done, and it will be visible

`public/apple-touch-icon.png` and `public/og.png` do not exist. This environment
has no rasteriser. `index.html` and the manifest reference both, so **iOS will
show a screenshot for the home-screen icon and link previews will have no
image** until they are produced. SVG masters and one-line commands are in
`brand/README.md`.

This is deliberately left referenced rather than silently omitted: a missing
image is noticed the first time someone shares the link, whereas a missing
reference is noticed by nobody.


## E20 Polkadex becomes Aksum Network - front end first, 2026-09-14

The marketing site already said Aksum Network; the app said Polkadex. The site
was ahead, not wrong.

**Decision from Ajeesh: display-only.** The chain and the engine still identify
the native token as `PDEX`, so the app shows the new symbol and keeps sending
the old id.

### Why a find-and-replace would have broken trading

The old symbol lived in two kinds of place and only one is copy:

| kind | example | safe |
|---|---|---|
| copy | "charges network fees in PDEX" | yes |
| identifier | `POLKADEX_ASSET = { ticker: "PDEX", id: "PDEX" }`, `isAssetPDEX()`, market `PDEXUSDT`, `tokenFeeId !== "PDEX"` | **no** |

Renaming the identifiers before the runtime does means every asset lookup, fee
check and market subscription stops matching - as an empty balance, not an
error.

### What was built

`CHAIN` now carries three fields: `name`, `nativeSymbol` (displayed) and
`nativeAssetId` (transmitted). `src/lib/chain/displaySymbol.ts` maps one way,
and **deliberately exports no inverse** - if there is nothing to call, nothing
can send a display string to the chain. A test asserts the module exports no
`undisplaySymbol`, `toAssetId` or `parseSymbol`.

`isMappingActive()` exists so a test fails the day `nativeAssetId` equals
`nativeSymbol`, which is the day this module becomes an identity function and
should be deleted rather than left in the render path.

### CHAIN existed, was tested, and had no callers

Forty chain-name literals had accumulated in pages and lib while `CHAIN.name`
was read by nothing. Config nothing reads changes nothing. They now route
through it, so this rename and the next are a one-file edit.

### Three things self-review caught

1. **Partial replacement produced contradictory copy.** Sentences read "Aksum
   Network charges network fees in AKSUM... you need about 0.02 PDEX" - two
   names for one token in one sentence, worse than not starting.
2. **The render path still showed the old symbol.** Balance lists render
   `asset.ticker` straight from the engine, so the native token read PDEX in the
   place users look most.
3. **A merge I decided against.** Bridge has a local `display()` mapping WETH to
   ETH. Folding it into `displaySymbol` looked tidy and would have been wrong -
   on a balance list WETH and ETH are different assets, and relabelling one as
   the other misdescribes a holding. Composed instead.

Recorded as learnings 1.9.

### Untouched on purpose

`PDEXUSDT` as the landing market, `POLKADEX_ASSET`, `isAssetPDEX`, and the six
`tokenFeeId !== "PDEX"` checks. All wire. They move when the runtime moves.

## Carried from Sprint 4 (2026-10-02)

See `SPRINT-04.md`, "Not done, carried forward": a reconnecting indicator
(P1), book sequence-gap detection (P2), unpriced markets showing `0` in the
Markets list (P2), validating the remembered trading account (P3), and the
first live testnet run of the Sprint 4 fixes.
