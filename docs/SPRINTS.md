# Sprints

**Start here when you pick up this repository.** The table says which sprint
branch is the latest, what it holds, and what comes next. Each sprint section
below says what was done, what was not, and why. Stories and acceptance
criteria are in `RELEASE-BACKLOG.md`; the finish line is `FEATURE-COMPLETION.md`.

## Current state

- `main` at `50521a3` holds sprints 0, 1, 2, 10 and 3, the venue team's PRs
  #39 to #44 and #46, and #45 (the Advanced view's word list).
- Latest branch: `strict-tdd-and-mainnet-plan` (below), from `main`.
- Next: sprint 4, `sprint-04-setup-one-screen`, from the latest branch.
- Waiting on others: the outside dependencies X1 to X13 in
  `MAINNET-RELEASE-PLAN.md` section 2.

## How sprints work

1. One branch per sprint, `sprint-NN-<name>`. A new sprint starts from the
   latest branch named in "Current state", so merging them in order is clean.
   Once sprint N is merged into `main`, sprint N+1's pull request shows only its
   own changes. When `main` moves for another reason (a venue PR), rebase the
   open sprint branches on it. A sprint that jumps the queue (10 did, after
   PR #33 merged) starts from the latest branch rebased on `main`, and the
   sprints after it start from it.
   The review's branch names (`fix/...`, `feat/...`) are superseded by these.
2. Work is test-driven (`HANDOVER.md` section 7): each behaviour's test is
   written first and seen failing (red), then passes (green), then a
   deliberate break of the code shows the test catches it (mutation probe).
   Each sprint section records its red runs and probes. Sprints 1 to 3 did
   not record them; from sprint 4 every sprint does. From 2026-11-25 CI
   enforces it (`HANDOVER.md` 7.1): `check-tdd` fails a branch whose changed
   module has no changed test reaching it, and `check-pr-body` fails a pull
   request without a red run and mutation probes.
3. A sprint is done when `tsc` is clean, every test passes with `.env.example`
   sourced, `yarn guards` and `yarn build` pass, an independent review has been
   answered, and this file records the outcome.
4. A sprint that hits an outside dependency ships what it can, marks the rest
   **left**, and names who it waits on. It never fakes the missing part.
5. Every sprint updates this file: the table row, its own section, and
   "Current state" above.

## Plan

The release to mainnet, its milestones, what each sprint must prove, the
outside dependencies and the gates are in `MAINNET-RELEASE-PLAN.md`. The table
below is the status of every sprint in it.

| # | Branch | Stories | FC | Size | Outside dependency | Status |
|---|---|---|---|---|---|---|
| 0 | `sprint-00-handover` | Handover, AI prompt, backlog, this plan, review | - | S | none | merged |
| 1 | `sprint-01-journey-defects` | A1, D6 | 01, 11, 14 | 2 d | none | merged |
| 2 | `sprint-02-one-vocabulary` | A2 part 1: Funds, Add funds, Transfer, header, navigation, shared, `TERMS`; inline-copy guard warns | 08, 14 | 3 d | none | merged |
| 3 | `sprint-03-indexer-client` | B1 | 09 | 3 d | none (fixture); Q3 to go live | merged |
| 4 | `sprint-04-setup-one-screen` | A3, D1 | 03, 04 | 3 d | Q7; K1 (default applies); V3 for the sponsored path | todo |
| 5 | `sprint-05-get-a-wallet` | A4 | 04 | 2 d | W1 (default applies) | todo |
| 6 | `sprint-06-add-funds-in-place` | A5 | 05 | 3 d | none for this slice | todo |
| 7 | `sprint-07-history-v2` | B3, A2 part 2; inline-copy guard fails | 09, 14 | 3 d | none | todo |
| 8 | `sprint-08-send-to-wallet` | A6 without lost-reply resolution (the network pays withdrawals: PR #42) | 06 | 3 d | V8 to close FC-06 | todo |
| 9 | `sprint-09-funds-one-balance` | A7 without USD | 08 | 2 d | none | todo |
| M1 | | **Milestone: the beginner journey is usable end to end, about 14 actions. First internal walkthrough on the reset testnet** | | | | |
| 10 | `sprint-10-adopt-venue-pr33` | R1 (jumped the queue: runs after 2, before 3) | 09, 16 | 1 to 2 d | PR #33 (merged 2026-11-19) | merged |
| 11 | `sprint-11-indexer-transfers` | B2 | 09 | 2 d | Q3, venue handlers in the testnet indexer | todo |
| 12 | `sprint-12-demo-mode` | A9 demo half | 14 | 3 d | none | todo |
| 13 | `sprint-13-remove-legacy` | D3, D2 (nginx half done in PR #43) | 03, 15 | 2 d | none | todo |
| 14 | `sprint-14-advanced-form` | C1 (tick and lot display done in PR #41) | 12 | 2 d | none | todo |
| 15 | `sprint-15-advanced-controls` | C2 remainder: the review preference and market-order estimate (time in force, maker only and expiry done in PR #44) | 12 | 2 d | none | todo |
| 16 | `sprint-16-indexer-trades` | B4 | 09 | 3 d | Q8 (vector and `formats.md` section 10), Q3; PR #33 done | blocked |
| 17 | `sprint-17-home-markets` | A8, markets sort and movers | 11 | 3 d | 24-hour figures need B4 or Q4 | todo |
| 18 | `sprint-18-advanced-speed` | C3 | 12 | 3 d | none | todo |
| 19 | `sprint-19-exit-screen` | D4 | 16 | 3 d | halted testnet drill; PR #33 done | blocked |
| 20 | `sprint-20-help-usd-charts` | A9 help half, A7 USD, B5 | 14, 08, 10 | 3 d | Q4; B4 for ranges | todo |
| 21 | `sprint-21-network-profiles` | E1 | 15 | 2 d | mainnet values: X1, X2, X4 | todo |
| 22 | `sprint-22-release-hosting` | E3 | 15 | 3 d | Ajeesh's hosts | todo |
| 23 | `sprint-23-operations` | E4: observability, status, runbook, RPC fallback | 15 | 3 d | Ajeesh's monitoring | todo |
| 24 | `sprint-24-security-hardening` | E5 | 03, 15 | 3 d | K1; an independent reviewer | todo |
| 25 | `sprint-25-legal-content` | E6 | 14 | 2 d | counsel, Ajeesh | todo |
| Q1 | qualification | testnet journey, `e2e/` on a schedule, live evidence per FC row | section 4.3 | 4 d | testnet | todo |
| Q2 | qualification | accessibility and performance budgets | section 4.2, 4.4 | 4 d | none | todo |
| Q3 | qualification | `UX.md` section 8 usability test | section 4.1 | 4 d | testers, demo mode | todo |
| Q4 | qualification | D5 two independent origins; exit drill | 15, 16 | 3 d | X9, Ajeesh's hosts | todo |
| 26 | `sprint-26-mainnet-candidate` | E2, E7 (candidate) | all | 2 d | X1 to X4, X13 | blocked |
| 27 | `sprint-27-add-from-another-network` | FC-07 bridge handoff and qualification | 07 | 3 d | decision L1; Hyperbridge confirmation | todo |
| 28 | `sprint-28-waiting-trades-to-the-end` | FC-02 remainder | 02 | 2 d | none (indexer outcomes after 16) | todo |
| B | closed beta | E7 | all | 2 weeks | mainnet venue | todo |
| L | launch | E7 | all | - | go/no-go signed | todo |

Critical path for O1: sprint 3 (done in code), then Q3 (a testnet indexer with the venue
handlers), then sprint 11, then Q8 (the outcomes test vector) and an indexer
that checks `outcomes_root`, then sprint 16. PR #33 is merged.

---

## Sprint 0: handover, backlog and plan

Branch `sprint-00-handover`, from `main` at `3af42c4`.

Done:

- `reviews/2026-11-18-full-review.md`: an independent review of the whole
  repository against O1, O2, O3 and rebrandability, with a state map, defects
  by file and line, the backlog and this sprint order.
- `HANDOVER.md`: the project summary for Vivek.
- `AI-ASSISTANT-PROMPT.md`: the prompt for an AI coding assistant.
- `RELEASE-BACKLOG.md` and this file.
- `README.md`, `ROADMAP.md`, `FEATURE-COMPLETION.md` and `CLAUDE.md` point at
  them; the learnings note in `CLAUDE.md` says what to do on a machine without
  Ajeesh's maintained copy.

Not done: nothing in code. The review did not see PR #33's diff; sprint 10
checked every statement about it against the merged diff (see sprint 10 and
the note at the top of the review).

---

## Sprint 1: journey defects

Branch `sprint-01-journey-defects`, from `sprint-00-handover`. Stories A1 and
D6. Defect IDs are those in `reviews/2026-11-18-full-review.md`.

Done:

- 3.1 C2: notification links come from `lib/routes` (`WALLET`, `transferLink`,
  `historyLink`); no `/transfer/PDEX`, no `/history`, no `/balances`. The
  removal notice no longer says "Don't worry your funds are safe".
  `notifications.test.ts` checks every href with `isAppPath`
  (`lib/routes/appPaths.ts`) and that none goes through a redirect.
- 3.1 C3: `lib/routes/history.ts` exports `HISTORY_TAB`, `historyTab` and
  `historyLink`; History, the notifications, OrderRecovery, SetPriceTrade,
  SimpleTrade and WaitingTrades all use them.
- 3.1 C4: the trading bar's market select lists `useMarkets()` (the Markets
  page's hook) through `lib/trading/marketOptions.ts`, navigates with
  `TRADE.trading`, is disabled while a trade step is open, and keeps the
  current market with a `MARKET_SWITCH` note when nothing is listed (loading,
  failed or empty) or only one market is. Never an empty select.
- 3.1 C5: `lib/connect/afterConnect.ts`. Connecting stays on the page it
  started from (query and typed draft kept); only `/` and `/trading` go to the
  landing market. ConnectWallet tests go through the real done screen.
- 3.1 C6: "created the first time you trade" replaced by
  `ADD_FUNDS.needsDevice`; Transfer links to the device page
  (`DEVICE_ACCESS.setup`, `/wallet/accounts`) beside that sentence only.
- 3.1 C7: the connect flow's Advanced step says backup files load from Wallet,
  backups (`CONNECT_WALLET.backupFile`). No Google Drive, no "account menu".
- 3.1 C8: language select removed from Settings.
- `/rewards`: out of the nav, route removed (the catch-all sends it to
  `/markets`), `TRADE.rewards` and `pages/Rewards.tsx` deleted.
- 3.4 U1: `num`, `usd`, `pct` return `UNKNOWN_FIGURE` (the ticker's hyphen,
  reused) for missing input or any string that is not a plain decimal. Real zero stays
  zero; `usd(0)` was "$0.00" by accident and is now so on purpose.
  `lib/format.test.ts` is new. No existing test asserted "0 for undefined".
- 3.4 U2: `orderStatusText` shows `ORDER_STATUS.unknown` for a missing status
  in Pro open orders and in History's open orders and order history.
- 3.4 U3: `tradeToneClass` paints a recent trade with no `price_change` in the
  neutral text colour.
- 3.4 U6: a blank wallet address on Add funds shows `ADD_FUNDS.addressUnknown`
  and no Copy button.
- CSV file names start with `CSV_PREFIX`, a slug of `BRAND.wordmark`.
- `check-brand.sh`: every name matches case-insensitively, the current one as
  `polkadex[ -]?orderbook`. Planted `dexifi`, `polkadex-orderbook`,
  `POLKADEX ORDERBOOK` and `PolkadexOrderbook` in a new file: all caught;
  "Polkadex chain": passes. Excludes unchanged.
- D6: `ci.yml` runs `yarn guards` in place of four named guards.
- New copy decks `marketSwitch`, `orderStatus`, `connectWallet`, checked in
  `copy.test.ts`; two sentences added to `ADD_FUNDS`.

Review fixes (independent review of sprint 1, "ship after fixes"):

1. Stored notifications keep their old hrefs in localStorage, so
   `lib/routes/notificationHref.ts` maps them on read in `normaliseLog`:
   `/transfer/<coin>` to the transfer form, old tab names to current ones,
   legacy paths through the redirects, anything naming no page to no link.
2. `num`, `usd`, `pct` accept a string only if it is a plain decimal, so
   "0x1A", "12abc" and "1,234.5" are unknown, not 0, 12 and 1.
3. Corrected this section's note on `CLAUDE.md` (fixed by the coordinator);
   the notifications comment names `isAppPath`, now an exported route list
   (`APP_PATHS`) with a test against `App.tsx`'s literal routes.
4. `claimTransfer`, `customTransfer`, `removeTradingAccount` and `claimReward`
   deleted (never emitted). The two transfer notices link to the Deposits and
   Withdrawals tabs; the test asserts every History link names a real tab.
5. Brand guard current name case-insensitive, as above.
6. The switcher keeps a stale list on a failed refresh; the failure note shows
   only when nothing is listed.
7. Transfer's setup link shows only with the needs-device sentence.
8. `pct` uses `tickerChange`, so 0 reads "0.00%" in both.
9. Tests: switcher disabled while an Advanced order waits for unlock (and
   enabled after); a History row with a missing price shows `UNKNOWN_FIGURE`;
   a typed amount survives a first connect plus the finish decision on the
   Trade screen. That last test drives `afterConnectPath` directly rather than
   mounting ConnectWallet, whose provider mocks conflict with the Trade
   test's; ConnectWallet's own tests cover its finish() through the done screen.
10. `afterConnectPath` stays on every page; only `/` and `/trading` go to the
   landing market.
11. `core/helpers/fillReport.ts` reads missing or unparseable quantities as
   unknown (`null`): "Some PDEX traded. We could not read how much." and a
   neutral title (`FILL_REPORT`), never "Filled 0". Its old test asserted 0
   and was corrected.

Results after the review fixes: `tsc` clean; 205 test files, 3341 tests pass
with `.env.example` sourced; `yarn guards` passes all nine; `vite build`
succeeds.

Not done, with reasons:

- D6 is only partly met: its criteria name an inline-copy guard and a
  chain-literal guard that do not exist yet (sprints 2 and 7). They will run in
  CI as soon as they are added to `package.json` "guards".
- The rest of the notification copy is still protocol words ("trading
  account", "funding account", emoji). That is A2, sprints 2 and 7.
- `CLAUDE.md`, `HANDOVER.md` and `AI-ASSISTANT-PROMPT.md` no longer say CI
  runs only some guards; the coordinator fixed them during review.
- `transferToTradingAccount`, `transferToFundingAccount` and
  `newTradingAccount` are kept; only `newTradingAccount` is emitted today.
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file before a release.

Self-review:

1. Which assumption did I make fastest? That "a trade or market page" means
   `/trading/:id` only; the review widened it to every page (fix 10). Second: that the Add funds address can be empty.
   `ConnectGate` already blocks an empty `mainAddress`, so U6 is a defensive
   branch and its test has to use a blank (`"   "`) address to reach it.
2. Did I do what the learnings warn against? The tone fix also turns an exact
   zero `price_change` neutral, like the ticker's "flat". That is a behaviour
   change beyond U3, stated rather than hidden. I also first missed that
   `parseFloat` reads a prefix, and that stored notifications outlive the
   producer fix; the review caught both (fixes 1, 2). History's
   transfers still show "-" for a missing status, which is the unknown figure,
   not a value, but is not words.
3. What did I delete or skip? Deleted `pages/Rewards.tsx`, `TRADE.rewards` and
   the language select; nothing else used them. `usd` and `pct` have no
   callers, so their fix is latent. History's tab labels and the Trade screen's other typed
   words remain (A2).

---

## Sprint 2: one vocabulary

Branch `sprint-02-one-vocabulary`, from `sprint-01-journey-defects`. Story A2
part 1. Words only: no layout or flow was redesigned.

Done:

- Navigation (`lib/routes/nav.ts`): Markets, Trade, Funds, from `TERMS`. Wallet
  and Activity are gone from the bar; History is linked from the Funds page and
  its page title is `TERMS.history`. No Home link (no Home page until sprint 17).
- View toggle: `TERMS.simple` / `TERMS.advanced`; the terminal's error label is
  `TERMS.advancedView`. No user-visible "Pro" remains (identifiers keep `pro`).
- New decks: `shell` (header, drawer, connect prompt), `funds`, `moveFunds`,
  `sendToWallet`, `collect`, `unlock`. Funds page heading "Funds"; panels
  "In your wallet" and "Ready to trade", column "In waiting trades"; Send to
  wallet sits on the Ready to trade panel. The transfer page is titled Add
  funds or Send to wallet by direction, its switch uses the same terms, its
  button is `TERMS.confirmInWallet`, "Asset" is "Coin". Send to wallet offers
  the wallet first, another network second (review 2.2 stuck point 9).
  ReadyToClaim, `lib/wallet/claims.ts`, `lib/wallet/transfer.ts`,
  `lib/account/lockState.ts` read from decks; claims say "collect"
  (UX.md 3.3); an unknown fee coin is said in words, never "".
- Account menu: This device (to `/wallet/accounts`), Settings, Disconnect.
  "Add money" is Add funds; "Connect Wallet" is `TERMS.connectWallet` in the
  header, `_shared`, Trade, ConnectWallet title and ConnectPrompt.
- UnlockModal (review 3.2 S2): no "encrypted". It says the key is kept in this
  browser, can trade within the device limits and cannot send funds out.
- `TERMS` gained `collect`, `markets`, `trade`, `inWallet`, `readyToTrade`,
  `inWaitingTrades`, `simple`, `advanced`; `UX.md` 6.1 gained the three
  balance names and Collect. Decks no longer retype terms (`addFunds`,
  `buyCoins`, `pricedOrder`, `waitingTrades`, `priceDraft`, `resultBalances`,
  `connectWallet`, `tour.ts`).
- Chain literals: `connectionStatus.ts` uses `CHAIN.name`; the two
  `core/constants` errors use `CHAIN.nativeSymbol`.
- `copy.test.ts` finds every deck with `import.meta.glob` (865 cases), fails
  when a deck types a multi-word term as a string, and checks that the per-deck
  allow list is used, real jargon, and reasoned. JARGON gained "node", "chain"
  (catches "on chain") and "sponsor". `stopTrade`, `waitingTrades` and
  `recentPrices` (Simple screens) were reworded to "the exchange" and "the
  network" to pass without an exception.
- `scripts/check-inline-copy.sh` (bash 3.2; `--fail` or
  `INLINE_COPY_MODE=fail`; `--list`), in `yarn guards`, warn mode.
  **51 findings at first** (62 after the review added toasts, below): TradingAccounts 10, Faucet 8, ConnectWallet 8,
  History 6, Bridge 3, CancelAllOrdersButton 3, TourCard 2,
  NotificationsPanel 2, ErrorBoundary 2, and one each in Trade, Markets,
  Legal, PriceChart, SettingsPanel, Maintenance, BridgeFees. Planted samples
  (title, aria-label, template label, one-line and multi-line JSX text) are
  caught; the old Wallet, Transfer and ReadyToClaim each produced findings.
- Tests: new `pages/Funds.test.tsx` (Funds and Send to wallet had none) and
  `components/layout/Header.test.tsx`; existing tests that asserted old wording
  (Trade drafts, Transfer, AddFunds flow, History, UnlockModal, lockState,
  claims, transfer, nav) now import the decks. Negative assertions have
  positive twins.

Results before review: `tsc` clean; 207 test files, 3512 tests; guards pass
(inline-copy warned 51); `vite build` succeeds.

Review fixes (independent review of sprint 2, "ship after fixes").

Answered questions: Collect is kept as the term; Confirm in wallet for both
directions is correct (no direction signs with the device key, now tested);
History stays under Funds; Send to wallet stays on the Ready to trade panel.

1. The withdraws provider's toasts and errors ("Processing Claim Withdraw ...
   block is finalized", "withdrawn your assets to your funding account") come
   from `COLLECT`. Every sentence about collecting links to History's
   withdrawals tab (`historyLink(HISTORY_TAB.withdrawals)`): the Funds page's
   History link (moved into the title row), Send to wallet's note, and the
   transfer result, which lands on withdrawals for a send and deposits for an
   add (it went to Open Orders). Tab labels stay for sprint 7.
2. `transferProgress` and `deviceTrade` reworded ("the exchange", "the
   network") and removed from the allow list; `UX.md` 3.2 and 3.3 amended.
3. (Superseded on 2026-11-23 by PR #42: the network pays withdrawals, ruling
   74, seen in the #39 testnet run, so a ready send says the network is
   sending it and collecting is a fallback.) "On their way to your wallet" is
   now "not ready to collect yet".
   `src/venue/README.md` (ruling 74) says verifiers pay a leaf on their own
   while a lane is open, but the app does not read that state until sprint 8
   and it is unproven live, so `COLLECT.afterSend` says "You may need to
   collect your coins in History later. That costs a small network fee."
   Send to wallet's page, the send form and the transfer result all use that
   one sentence (`SEND_TO_WALLET.collect` is `COLLECT.afterSend`).
4. The send form shows `SEND_TO_WALLET.collect` above "Confirm in wallet",
   with a test that it is above the button and a twin that it is absent when
   adding.
5. The allow list is frozen: a fixed set of seven decks, each with a `MAX`
   count of jargon strings (deviceSetup 17, deviceAccess 9, deviceRemoval 28,
   depositRecovery 13, orderRecovery 4, cancelRecovery 5, recoveryPrivacy 2).
   A count over max fails; under max fails with "Lower MAX.x to n".
6. Guard: an unknown `INLINE_COPY_MODE` exits 2; "/*" inside a "..." or
   `...` string on the line no longer opens a comment; `toast(...)`,
   `toast.error(...)` and the like with 3+ words are reported. Checked with
   mawk (this machine's awk; no gawk features used). Findings: **62** (51 +
   11 toasts in ConnectWallet, Bridge, TradingAccounts; the string fix found
   none). One and two word labels are a documented gap: counting them gives
   212 findings, mostly button names and headings, which would bury the
   sentences. Blind spots, also in the script header: 1-2 word labels; strings in
   expressions, function arguments, `purpose="..."`, `new Error(...)` and
   `onHandleAlert(...)`; prose lines with quotes or brackets; multi-line
   strings; "/*" inside a '...' string or multi-line template.
7. Tests: `core/hooks/useWithdraw.test.tsx` pins that a send is signed with
   `walletKey(main, getSigner(main))`, never the device; the Header test
   checks Funds is `aria-current` on `/wallet/activity`.
8. `UX.md` "Activity" to History (lines 148, 311). `TERMS` now has
   `inSentence`, so sentences name terms mid-sentence ("or add funds", "to
   collect") from `TERMS`; the terms.ts claim now says inflected forms
   ("Collecting...", "sends") still need a hand check. Removed
   `COLLECT.accepted` and its only caller `withdrawAcceptedMessage` (no screen
   used it). Tour "Add money" is `TERMS.addFunds`. The button between the
   Funds panels says Add funds. `UNLOCK.noDevice` no longer tells a
   connected user to connect. Lowercase terms in sentences come from
   `inSentence(TERMS.x)` (pricedOrder, addFunds, collect).

Results after the review fixes: `tsc` clean; 208 test files, 3525 tests pass
with `.env.example` sourced; `yarn guards` passes all ten (inline-copy warns
62); `vite build` succeeds.

Not done, with reasons:

- Recovery decks keep "node" and "chain" under the frozen allow list
  (`deviceSetup`, `deviceAccess`, `deviceRemoval`, `depositRecovery`,
  `orderRecovery`, `cancelRecovery`, `recoveryPrivacy`). Not mass-rewritten,
  per the brief; `deviceSetup` goes with A3 (sprint 4).
- `TRANSFER_PROGRESS` still says "transfer"; the transfer page still has two
  directions and a code-level funding/trading model until sprints 8 and 9.
- The withdraws provider still passes chain and gateway error text through
  `onHandleError` unchanged when signing or the venue fails; only the errors
  it throws itself are from the deck.
- `core/constants/notifications.ts`, History's tabs and empty texts,
  ConnectWallet, TradingAccounts, Faucet, Bridge: A2 part 2 (sprint 7) and
  later. `ErrorMessages` in `core/constants` still say "funding account" and
  "atleast"; only the token symbol was fixed.
- Trade.tsx passes `purpose="place this order"` to UnlockModal (a prop the
  guard does not scan), and its stat labels ("Last", "24h Volume") are typed.
- Chain and token literals left: `lib/hyperbridge/substrateToEthereum.ts`
  (`web3Enable("Polkadex Bridge")`, console text, two errors),
  `ethereumToSubstrate.ts:58`, `config/bridge.ts:82-90`,
  `core/helpers/getChainFromTicker.ts`, `isAssetPDEX.ts`,
  `signAndSendExtrinsic.ts:23` (asset ids), `Bridge.tsx` `AUTOSWAP_PDEX`.
  Bridge files are sprint 13 or later; there is still no chain-literal guard.
- Account menu has no Help or Status (they do not exist yet).
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file.

Self-review:

1. Which assumption did I make fastest? That "Collect" is UX.md's word: 3.3
   uses "collected" in the Returned row and A6 names a "Collect" button, so I
   added it to `TERMS` and 6.1. Second: that the transfer button can be
   `Confirm in wallet` for both directions. Send to wallet is signed by the
   wallet (`useWithdraw` uses the main address signer), so it is true today,
   but a reviewer should confirm no direction signs with the device key.
2. Did I do what the learnings warn against? Moving History out of the bar
   removes a top-level route on desktop and mobile alike (no 5.9 drift), and
   the Funds page links it; but it is one more click. Also, the new Funds
   test asserts "deposit" and "withdraw" are absent from rendered text, which
   would break if a coin were named so; it uses a fixture coin.
3. What did I delete or skip? Deleted `ADD_FUNDS.have` (its caller moved to
   `MOVE_FUNDS`) and the "Withdraw" button under the wallet panel (moved to
   Ready to trade as Send to wallet). Removed the Wallet item from the account
   menu (Funds is in the bar). The inline-copy guard misses strings inside
   ternaries and prose lines with quotes, so 51 is a floor, not a count.

Fixes from Vivek's review of PR #36 (2026-11-20), test-driven:

- `src/lib/onboarding/tour.ts` still said "trading account" and claimed there
  is no second account, which is false while Funds shows the wallet apart from
  what is ready to trade (review C12, shown on Markets). The walk-through's
  sentences now live in `src/copy/tour.ts` in plain words. Red first: the new
  test failed on the missing deck; then it passed. Probe: putting "There is no
  second account." back into the deck fails the test; restored.
- `scripts/check-inline-copy.sh` exited 0 in warn mode at any count. It now
  fails above a `BASELINE` of 62, so the count can only go down. Probe: one
  typed sentence added to a screen made the guard exit 1 at 63; removed.

---

## Sprint 10: adopt venue PR #33

Branch `sprint-10-adopt-venue-pr33`, from `sprint-02-one-vocabulary` rebased on
`main` at `31f96ac`, which merged venue PR #33 (`venue/api-d36488f`, commits
`6359ad2` to `083fd83`) on 2026-11-19. Story R1. It jumped the queue: the order
is now 0, 1, 2, 10, 3, 4 and on, and the branches merge in that order.
`src/venue/` and `.env` untouched.

Done:

- Disputed holds in plain words. Since ruling 82 the venue service writes
  "DISPUTED: the slow lane waits for a dispute on an earlier snapshot" for a
  held slow-lane claim, and History printed every status as it came ("READY:
  fast lane, paid at once", "WAITING: slow lane opens at block 1300 (now
  1100)", "CONFIRMED"). `lib/wallet/transferStatus.ts` (import-free) reads the
  word before the reason into a kind per direction; `copy/transferStatus.ts`
  words each kind; History's deposits and withdrawals, on screen and in the
  CSV, show only those words. A dispute hold reads `COLLECT.held` (reworded
  in review, below). No time is said. An
  unknown or missing status reads "We do not know where this stands yet.",
  never the value (it was the raw text, or "-").
- The collect panel (`ReadyToClaim`) says `COLLECT.held` in place of its usual
  line when a not-ready send is held (`claimState` settling now counts `held`;
  `isHeld` in `lib/wallet/claims.ts`). Tests pin that a held send is settling
  and never claimable, gets no Collect button beside a ready one, and that the
  withdraws provider claims only the ready leaf of a snapshot with a held one.
- Places searched for a status shown to the user: History (both lists and the
  CSV), the collect panel, Transfer progress (`TRANSFER_PROGRESS` shows no
  withdrawal status), notifications (none carries a status), the withdraws
  provider's toasts (from `COLLECT`). Only History printed one.
- The exit gate in the service layer, for sprint 19: the service's
  `ChainReader.exitRecord` calls the venue layer's `exitRecord` on the shared
  connection; `venueService().exitStatus()` returns `{ state: "open",
  snapshotId }` or `{ state: "closed", reason, refusal, refusals, detail,
  opensAt, now }` (`venue/exitStatus.ts`). `reason` is the plain sentence from
  `copy/exitStatus.ts` (one per `EXIT_REFUSALS` name, an unknown name said as
  not known); `detail` is the venue's own sentence (`exitRefusalText`) for
  Advanced. Tested against a mocked chain per the venue README's mock notes
  (halted, haltedSince, openDisputes, exitDelay at the finalised head), each
  refusal, the open twin and a failed read. No `src/venue` change was needed.
- Docs: `INDEXER.md` section 1 has the file (`snapshots/<id>/outcomes.scale`),
  format reference (`formats.md` section 10, `OutcomeRecord`), the root
  (`outcomes_root`, last in the 198-byte summary), the rule, and the test
  window's place (venue repository `docs/outcomes-vectors.json`; ask to copy
  it into `src/venue/fixtures`); `VenueSnapshot` gained `outcomesRoot`;
  `VenueTrade` and `VenueOrder` are marked unconfirmed until section 10 is
  read. `ARCHITECTURE.md` 3.2, `ROADMAP.md` (V1 done, Q8 partly answered, PR
  #33 rows), `HANDOVER.md` sections 2, 4, 5 and 7 (PR #33 row removed; V9
  genesis answered), `RELEASE-BACKLOG.md` (R1, B4, D4), the matching-engine
  whitepaper (ruling 84's fee split) and a dated note at the top of the
  2026-11-18 review listing its corrections.
- Searched outside `src/venue` for what PR #33 changes: no switch over the
  venue's `ClaimState` (only `disputeThrough` is imported); `Snapshots` is read
  only through the runtime's metadata, by name, so the longer summary changed
  no reader; no read of the fee account or treasury share (the venue's
  `removedReads.test.ts` scans all of `src`); nothing refused an account that
  is another's trading key (ruling 83); the old genesis `0xd05df810...` is in
  no tracked file. It is still in the local, read-only, git-ignored `.env`.

Verified against the diff (what the docs said about PR #33): `outcomes_root`,
the 198-byte summary, `exitGate`, the disputed hold and the 17 November genesis
are all in it. Corrections: it names the outcomes format but does not carry
`formats.md` section 10 or the test window (B4 and the review said "file
format"); `.env.example:327` was the 28 October genesis, as the review feared;
it does not give the pallet's start block (V9); it wired the dispute hold into
the venue service itself (V11). It also removed the fee account (ruling 84) and
changed registration (ruling 83), which no doc foresaw and nothing here used.

Results before review: `tsc` clean; 212 test files, 3622 tests pass with
`.env.example` sourced; `yarn guards` passes all ten (inline-copy warns 62,
unchanged); `vite build` succeeds.

Review fixes (independent review of sprint 10, "ship after fixes"):

1. `ExitNotOpen` is a missing, disputed or revoked base as well as a recovery
   record. `exitStatusOf(gate, record)` now takes the `ExitRecord`; only a
   governance (recovery) base says to collect in History
   (`EXIT_STATUS.recovered`); otherwise "You cannot take your coins out this
   way right now."
2. Only the first refusal was worded, so `[ExitTooSoon, DisputePending]` read
   "after a set wait" with `opensAt` null. While the venue is halted and
   `opensAt` is null, the bar no wait clears (`ExitNotOpen`, `DisputePending`)
   is worded; `worded` names it, and `refusal` stays the chain's first for
   details. Tests for `[ExitTooSoon, DisputePending]`, `[ExitTooSoon,
   ExitNotOpen]` and `[DisputeWindowOpen, DisputePending]`, with twins.
3. History's held test counts the sentence (row and panel: two) and asserts
   the waiting and mixed lines are absent, so the shared sentence no longer
   lets a wrong panel pass.
4. A revoked send: "A safety check stopped this send. You cannot collect it
   for now. This page will say what happens next." No outcome promised; V10
   asks the venue team what a revoked send means for the user.
5. `exitStatus()` no longer rejects with the chain's sentence: a failed read,
   or a runtime from before ruling 82 (config error naming `VENUE_PALLET`), is
   `{ state: "unavailable", reason: EXIT_STATUS.unreadable, kind }`. Tests:
   network, config, unknown; and the reader with the pallet present but no
   `ExitDelay` or `HaltedSince`.
6. The collect panel uses the held line only when every not-ready send is
   held; with some held and some only waiting it shows the usual line and
   `COLLECT.someHeld` ("Some of them are in a safety check."). The withdrawal
   table is typed `Record<StatusWord, ...>` from the service's
   `TransactionStatus`, so a new status word fails the build (checked with a
   probe file), and a test drives every `laneStatus` branch to a known kind.
7. Answered question 4: "wait until it ends" read as a promise. Held: "A
   safety check is under way. You cannot collect these coins for now. This
   page will say what happens next." Exit (`DisputePending`): "A safety check
   is under way. You cannot take your coins out until it ends." Tests assert
   no outcome words.

Results after the review fixes: `tsc` clean; 212 test files, 3647 tests pass with
`.env.example` sourced; `yarn guards` passes all ten (inline-copy warns 62);
`vite build` succeeds.

Not done, with reasons:

- No screen reads `exitStatus()`; that is sprint 19. Its words are a draft
  for the venue team to confirm (V10). Turning `opensAt` (a block) into a time
  is the screen's job.
- The outcomes test window and `formats.md` section 10 are not in this
  repository (Q8), so `VenueTrade` and `VenueOrder` stay unconfirmed.
- The pallet's start block on the reset testnet (V9) is not in PR #33.
- The local `.env` still carries the old genesis; it is read-only and
  git-ignored. Copy `VENUE_GENESIS_HASH` from `.env.example` before running
  against the reset testnet.
- History's tab labels, column heads and empty texts stay typed (sprint 7).
- The maintained UX learnings file is not on this machine, so the local copy
  was not diffed. Ask Ajeesh for the current file.

Self-review:

1. Which assumption did I make fastest? That every "DISPUTED" is a hold. Two
   are disputes on the send's own snapshot (a signer's, and a public one with
   no fast-lane room), which can end in a revocation, not only a wait. The
   first wording ("Your coins wait until it ends") hid that; the review's
   wording promises no outcome. Second: that `ExitNotOpen` always meant a
   recovery record; the review caught that it does not (fix 1). The
   recovered sentence still assumes the gateway lists the recovery
   snapshot's sends; V10 should confirm.
2. Did I do what the learnings warn against? The CSV now carries the plain
   sentence, not the raw status, so a support reader loses the lane and block.
   Chosen deliberately (never show a raw status); the venue's reason is not
   kept anywhere the user can reach.
3. What did I delete or skip? Nothing deleted. `ReadyToClaim` has no test of
   its own; it is covered through `History.test.tsx`.

## Sprint 3: indexer client and browser cache

Branch `sprint-03-indexer-client`, from `sprint-10-adopt-venue-pr33`. Story
B1, the foundation of objective O1. `src/venue/` and `.env` untouched. Nothing
user-visible changes: no screen imports `src/lib/indexer` yet, and the build
tree-shakes it out (below).

Done:

- `INDEXER_URL` declared in `envKeys.ts` (optional, empty by default) and read
  once by `src/config/indexer.ts` as `none`, `ready` or `invalid`. Empty is
  `none`, a tested state, never an error. An absolute http(s) URL or a path on
  the page's origin; credentials, queries and fragments are refused without
  echoing the value. `ipfsBuildProblems` requires an absolute https URL when a
  static build sets one. Documented, empty, in `.env.example` and
  `.env.ipfs.example`; a test asserts both are empty.
- `src/lib/indexer` (`ARCHITECTURE.md` section 4 has the module table):
  - `account.ts`: SS58 with prefix 42 or 88, or 32-byte hex, to lowercase
    `0x` hex; other prefixes, bad checksums and short keys refused. Tested
    against polkadot.js's own encoder.
  - `queries.ts`, `client.ts`, `rows.ts`: the five `INDEXER.md` section 3
    queries plus health, by plain `fetch` POST. Cursor paging (`first` 100,
    at most 500; at most 20 pages a refresh, resumable), 15 second timeout, an
    `AbortSignal`, and a transport that ignores its signal still ends on time.
    Every call resolves to a classified failure (network, timeout, aborted,
    http, graphql, malformed) with a separate detail, never a throw. Every row
    is checked: digits stay strings, `tsMs` a safe integer, hex keys, zoned
    dates, ids consistent with their fields, rows belong to the account asked
    for and arrive in order after the stored position. A bad page is refused
    whole and the cursor stays before it.
  - `cache.ts` and `idbStore.ts`: one list per chain, account and kind with
    rows, GraphQL cursor, position (trades: `seq`, `fill`), refresh time and
    completeness. Dedupe by id; orders newest per id. Storage behind a three
    method interface; IndexedDB when it opens, memory otherwise or after any
    failure, and every state says which. Clearing by account, chain or all.
  - `coverage.ts`: the structured coverage states for sprint 7's words.
  - `merge.ts` and `tradeId.ts`: `ARCHITECTURE.md` 3.4. The gateway mapping
    (`mapping.ts` `toUserTrade`) now builds its id with the same `tradeId`, so
    the formats match by construction; a test runs both on one trade.
- Health asks for SubQuery's `_metadata.genesisHash` as well, and coverage
  says `wrongChain` when it is not `VENUE_GENESIS_HASH`: one hex key is the
  same account on every chain, so another chain's indexer would otherwise show
  someone's history from the wrong network as theirs.
- Fixtures: one GraphQL reply per query in `src/lib/indexer/fixtures`,
  hand-written from `INDEXER.md`. `contract.test.ts` parses `INDEXER.md`'s
  schema and fails if a selection or a fixture row has a field the entity does
  not, or lacks one it has (proved by planting a missing field and an extra
  one). `INDEXER.md` section 5 records what the client holds the indexer to,
  that the fixtures are not recorded from a live indexer (Q3), and that the
  trade and order fields wait on `formats.md` section 10 (Q8).
- No copy added: coverage is structured, words come in sprint 7.

Results: `tsc` clean; 221 test files, 3840 tests pass with `.env.example`
sourced (190 new, 9 new files); `yarn guards` passes all ten (inline-copy warns
62, unchanged); `vite build` succeeds. Main chunk 2,807,363 bytes before (HEAD
built the same way) and 2,807,904 after (+541 bytes, gzip +0.24 kB): the shared
`tradeId` and the new setting. No chunk contains the indexer's queries.

Not done, with reasons:

- No React hook. A thin `useIndexedHistory` would have to choose where the
  genesis, the account and the refresh cadence come from, which is History's
  design (sprint 7) and live transfers' (sprint 11); built then, it is a few
  lines over `refreshList` and `coverageOf`.
- No live check: there is no testnet indexer (Q3). The fixtures are written
  from the contract; replace them with recorded replies when one runs.
- `fake-indexeddb` is not installed (not available offline). The adapter is
  tested with a hand fake of the calls it makes; the cache logic through the
  memory store. No test runs a real browser's IndexedDB.
- `VenueTrade` and `VenueOrder` fields stay unconfirmed (Q8).

Self-review:

1. Which assumption did I make fastest? That the query service writes
   `BigInt` as digit strings, `Date` with a zone, and has
   `_metadata.genesisHash`. All three are PostGraphile and SubQuery behaviour
   as I know it, not seen from our indexer. If any is wrong, every page is
   refused as malformed: History would say it cannot read the indexer, never
   show wrong rows, but nothing would load until the reader is changed. The
   first thing to do with a live indexer is record its replies over the
   fixtures. Second: that the gateway's `ts_ms` and the indexer's `tsMs` are
   one clock (the order log's time); the merge sorts by it, and `formats.md`
   section 10 has to confirm the file carries it. Third: a stored GraphQL
   cursor is assumed to stay valid; if a re-indexed or upgraded indexer
   refuses it, that list fails as graphql on every refresh until the cache is
   cleared. Sprint 7 should offer the reset, or clear a list whose cursor is
   refused.
2. Did I do what the learnings warn against? Coverage first reported
   `blocksBehind: 0` when only pages remained and the real gap was within
   tolerance: a made-up value. Fixed to the measured gap with a test. A failed
   refresh with no cache returns `rows: []` beside its `error`; the screen must
   check the error first (rule 3), and `coverageOf` returns `unreachableEmpty`
   for it, never an empty "up to date".
3. What did I delete or skip? Nothing deleted. Skipped: the hook, a real
   IndexedDB, a bound on cached rows (an active trader's list grows without
   limit), and two tabs refreshing one list at once (both write, the later
   wins; dedupe keeps it correct but one may refetch). Also found: in jsdom an
   SS58 checksum fails (its `TextEncoder`), as `src/venue`'s tests already
   knew; the tests that decode addresses run in node. A future component test
   that passes an SS58 address into `accountHex` under jsdom will see "checksum
   does not match" for that reason, not a bug in the code.

Review fixes (an independent review checked the queries against the SubQuery
and PostGraphile sources; verdict: ship after fixes):

1. `$fromMs` is now `BigFloat!`: SubQuery stores `BigInt` as Postgres
   `numeric`, which PostGraphile exposes as `BigFloat`, so the market-trades
   query would have failed validation on every call.
2. Dates without a zone are read as UTC: SubQuery stores `Date` as
   `timestamp` without time zone. The old rule refused every deposit and
   withdrawal page. The fixtures now carry zone-less times.
3. A null `_metadata.genesisHash` is its own state, `chainUnverified`, not the
   right chain.
4. `refreshList` takes the indexer's own health from the same refresh and
   stores nothing unless it names this chain (`wrongChain`,
   `chainUnverified`).
5. Replies are read with a byte cap (8 MB: declared length, stream, or text),
   and fetch sends `credentials: "omit"` and `redirect: "error"`.
6. A rebuilt indexer is detected: `_metadata.deployments` is kept beside each
   list, and a change reads the list again from the start. A stored cursor the
   indexer refuses (a GraphQL error) is read once from the start instead of
   blocking the list. `revoked` is proposed on `VenueTrade` and `VenueOrder`,
   read by the client, and the merge marks such rows not proven.
7. An empty `reason` is no reason; an unknown `outcome` is still refused (it is
   a contract question, never guessed).
8. Stored positions are validated field by field; the list format is version
   2 (a version 1 list is dropped and read again).
9. Orders page by `[SNAPSHOT_ID_ASC, ID_ASC]` with a snapshot position: a new
   row always belongs to a later snapshot, so text ordering of ids can no
   longer skip a row that shares the cursor's time.
10. `INDEXER_URL` as a path is resolved against a fixed base and must stay on
    it, with no backslash, query or fragment.
11. Clearing history after a storage failover clears the browser's store too.

Left from the review: the IndexedDB adapter's blocked, version-change and
quota paths are handled in code (`idbStore.ts`) but tested only through the
hand-written fake, not a real IndexedDB; and every contract assumption still
needs replies recorded from a live indexer (Q3), because fixtures written from
the same document cannot catch a wrong document.

Fixes from Vivek's review of PR #38 (2026-11-20, changes requested),
test-driven:

- Revoked snapshots now reach rows already cached. The indexer marks a revoked
  snapshot's rows in place, but the cache only read rows after its cursor, so a
  trade cached before its revoke kept `revoked: false` and `merge.ts` called it
  proven. Each refresh now reads every revoked snapshot id
  (`client.revokedSnapshots`, `venueSnapshots` filtered on `revoked`) and marks
  the cached trades and orders of those snapshots. A mark is never taken back.
  `ListState.revocationsChecked` says whether the read succeeded, and
  `mergeTrades` takes it: without it nothing is proven. Red first: four new
  tests failed (the revoke after the cursor passed the row, the unread case,
  and the client query twice). Probes: dropping the mark from the refresh fails
  two tests; proving rows without the read fails one; both restored.
- `INDEXER.md` now says orders arrive by `snapshotId` (the code pages them so)
  and lists `rejected` among the outcomes; it documents the revoked-snapshots
  query. `contract.test.ts` checks all three against the document.

---

## Between sprints: issue #52, 24-hour figures

Branch `fix-52-day-figures`. The venue's ticker carries the bid, the ask and the
last fill and no 24-hour figures, so on the testnet the trading bar, the markets
list and the Simple header showed a hyphen for every change and volume.
`dayFiguresState` (`src/lib/trading/tickerDisplay.ts`) is "shown" when any market
has a change or a volume (zero counts), "none" when tickers were read and none
carries one, and "unknown" when no ticker was read (still loading, or every read
failed: `useMarkets` now returns `tickersRead`). On "none" the bar and the list
leave the 24-hour cells out and say once "We cannot show the last day's price
change or volume yet." (`src/copy/dayFigures.ts`); on "unknown" they show
neither. The Simple header shows nothing for an unknown change. When the
gateway serves the figures they return on their own, and only a market without
them shows the hyphen.

- Red: `tickerDisplay.test.ts` 5 failed (`dayFiguresShown is not a function`);
  `Trade.pro.test.tsx` and `Markets.test.tsx` failed to load with no deck, then,
  with the deck, failed on the missing sentence (bar 1, list 1);
  `SimpleTrade.test.tsx` 1 failed (the hyphen was there).
- Probes, each caught: volume ignored (1), change ignored (1), every instead of
  some (4), zero volume treated as absent (1), bar always or never showing the
  cells (1 each), list always showing the columns (1), Simple showing the hyphen
  (1). Deciding the list's columns on the filtered rows SURVIVED; a search test
  was added and catches it (1).
- Review (Fable, ship after fixes): the sentence showed before any ticker was
  read and after a failed read, so it would flash on every load of a venue that
  serves figures, and the words could read as "flat and no trades". Red: 9 new
  tests failed (`dayFiguresState is not a function`, `tickersRead` undefined,
  the sentence shown while loading and after a failed read). Probes, each
  caught: nothing read taken as "none" (5), the list's note without its
  non-empty guard (1), the bar or the list ignoring `tickersRead` (2 each),
  `tickersRead` always 0 (1). A separate loading state was dropped: with
  nothing read it never changed the outcome, and its probe survived.
- Green: tsc clean; 230 files, 4,014 tests; guards; build.
- The data half (what the gateway should serve) is answered on the issue.

## Venue team PRs #39 to #44

Merged into `main` after review and a full local check of the combined tree
(tsc, every test, guards, build):

| PR | What | Merged | Our sprints it covers |
|---|---|---|---|
| #39 | End to end harness against the testnet (`e2e/`, not in CI) | c387834, 2026-11-20 | qualification (live evidence) |
| #40 | A fresh browser connects; v5 blocks decode; setup sends once | 13b8e94, 2026-11-20 | part of 4 |
| #43 | nginx `/v1/` and security headers | b73f6df, 2026-11-20 | the nginx half of D2 (13) |
| #41 | Last prices, tick and lot places, refusal words, stacked notices | c5dd83c, 2026-11-23 | part of C1 (14) |
| #44 | Time in force, maker only, expiry, outcome toasts | ac1ed7b, 2026-11-23 | most of C2 (15) |
| #42 | Withdrawals paid by the network, mixed totals, phone header | 8f6b7cd, 2026-11-23 | part of A6 (8) and A7 (9) |

Follow-ups left on the PRs: a reasonless venue `invalid` error can still show
its own sentence on the Advanced form (#41); "Nothing traded" shows as a
success toast (#44); the ready-to-collect panel says both that the network is
sending and that you confirm to collect (#42).

## Between sprints: the Advanced view's word list

Branch `advanced-word-list`, from `main` at `8f6b7cd`. Ajeesh's decision on
2026-11-23, after PR #44 had to call the option "Post only" because "maker" is
banned in every deck.

- `ADVANCED_WORDS` in `src/copy/check.ts`: maker, taker, maker fee, taker fee,
  limit order, market order, order book, depth, spread. All are still in
  `JARGON`, so the Simple view never shows them.
- `copy.test.ts` names the Advanced decks (`advancedTerms`, `orderOptions`);
  only they may use the list, each must use it, no other deck may import
  `ADVANCED_TERMS`, and the Simple view's code may not import either deck.
  "Post only" is now banned spaced as well as hyphenated.
- `src/copy/advancedTerms.ts` holds the Advanced view's own terms;
  `ADVANCED_TERMS.makerOnly` is "Maker only", as `UX.md` and `PRODUCT.md`
  planned. `TERMS.postOnly` is gone.
- Test-driven: the new tests failed first (the deck did not exist), then
  passed. Probes: dropping "maker" from the list fails four tests; a Simple
  deck importing the Advanced terms fails two; both restored.

## Between sprints: Post only again

Branch `fix/post-only`, from `main` at `1fa9223`. The Advanced form's option is
called "Post only" again, as PR #44 shipped it. #45 had renamed it "Maker only".

- `ADVANCED_TERMS.postOnly` is "Post only", in place of `makerOnly`. The options
  deck, the form's label and help text, the service's refusal and their tests
  use it, and the e2e helper finds the checkbox by that name.
- `ADVANCED_WORDS` allows "post only", so the Advanced decks may say it. It
  stays in `JARGON`, spaced and hyphenated, so no other deck may. The
  hyphenated spelling stays off the Advanced list, so the option has one
  spelling. "Maker only" leaves the Advanced word list in `UX.md` 6.1.
- `UX.md` 2.3, 2.4 and 6.1, `PRODUCT.md` 5.4, `ROADMAP.md` and
  `RELEASE-BACKLOG.md` C2 say Post only.
- Test-driven: against main's code 3 of the 1,068 tests in the copy, service
  and Advanced form files failed (the Advanced list refused "Post only",
  `ADVANCED_TERMS.postOnly` did not exist, the service's refusal key was
  missing), then all passed. Probes, each caught and restored: dropping "post
  only" from `ADVANCED_WORDS` fails 5 tests, calling the term "Maker only"
  fails 1, dropping "post only" from `JARGON` fails 4, another word on the
  form's checkbox fails 1, and another sentence for the service's refusal
  fails 1. The e2e spec was not run.

## Between sprints: strict TDD enforced, and the mainnet plan

Branch `strict-tdd-and-mainnet-plan`, from `main` at `50521a3`. Ajeesh asked
on 2026-11-25 for a strict test-driven process and a detailed plan to mainnet.

- `scripts/check-tdd.sh` (with `check-tdd.mjs`), in `yarn guards`: a changed
  module under `src/` needs real test lines added that reach it within two
  imports, or a `TDD-exempt: <file> - <reason>` commit trailer. It checks
  uncommitted work too. In CI it compares a pull request with its base, fails
  when it has no base, and skips a push to `main`.
- `scripts/check-pr-body.sh`, in CI on pull requests, with
  `.github/pull_request_template.md`: the description must record the red run
  and the mutation probes.
- `yarn test:scripts` runs both scripts' tests in CI.
- `HANDOVER.md` 7.1, `ENGINEERING-RULES.md` rule 15, `CLAUDE.md` and the AI
  assistant prompt say how it is enforced.
- `MAINNET-RELEASE-PLAN.md`, Epic E in `RELEASE-BACKLOG.md`, and sprints 21 to
  26, Q1 to Q4, beta and launch in the plan table above.
- Test-driven: `scripts/checkTdd.test.mjs` was written first; all 11 cases
  failed with no script, then passed. Two cases for imports followed through a
  page were then added: the one for a component reached through its page failed
  against the first version (which only accepted a direct import), and both
  pass with `check-tdd.mjs`. Probes, each caught and
  restored: accepting any changed test as reaching the module (3 failures),
  dropping the exemption's reason (1), and keeping the template's placeholder
  comment as content (1).
- Run over the merged pull requests with its final rules, `check-tdd` passes
  #39, #40, #42, #43 and #46, and flags #41 (`Trade.tsx` changed with no test
  reaching it, and a move out of `messages.ts` that would need a `TDD-exempt`
  line) and #44 (`src/lib/trade/draft.ts`, no test within two imports).
- Review fixes (Fable, request changes, all fixed test-first): a test counts
  only with added non-blank lines and not for `import type` or a rename; two
  hops instead of three (a blank line in one page test reached 46% of `src`);
  `.js` and `.jsx` checked and `.js` specifiers resolved; the `next/navigation`
  alias; uncommitted and untracked work checked; exemptions printed; a missing
  base fails in CI; CI re-runs on an edited description; the description check
  strips comments over several lines, rejects "n/a", keeps text between two
  comments, and reads CRLF and long bodies. Seven new tests failed first; seven
  probes (three hops, no added-line rule, no `.js` mapping, no CI failure,
  counting `import type`, no comment stripping, allowing "n/a") were each
  caught. 20 script tests pass.
- Not done: mutation testing by tool. Stryker was tried and left out
  (`HANDOVER.md` 7.1): its sandbox could not load `.env.example`, and in place
  it left mutated files behind after a crash.
- First CI run (PR #49): `yarn test:scripts` failed 1 of 20 on GitHub only.
  The runner sets `CI=true`, the test inherited it, and a missing base then
  failed as designed instead of skipping. Red: `CI=true node --test
  scripts/checkTdd.test.mjs` failed that case. The test helper now starts
  each case from a local run (`CI` and `TDD_SKIP` cleared). Probes: without
  the `CI` reset, 1 failure under `CI=true`; without the `TDD_SKIP` reset, 10
  failures under `TDD_SKIP=x`.
