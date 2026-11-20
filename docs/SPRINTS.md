# Sprints

**Start here when you pick up this repository.** The table says which sprint
branch is the latest, what it holds, and what comes next. Each sprint section
below says what was done, what was not, and why. Stories and acceptance
criteria are in `RELEASE-BACKLOG.md`; the finish line is `FEATURE-COMPLETION.md`.

## Current state

- Latest sprint branch: `sprint-02-one-vocabulary` (done, reviewed, awaiting merge)
- Based on: `sprint-01-journey-defects`
- Next: sprint 3, `sprint-03-indexer-client`
- Waiting on others: PR #33 merge (Ajeesh), Q3 testnet indexer (Ajeesh), Q4
  datafeed (Ajeesh), K1 and W1 decisions (Ajeesh), Q7, Q8, V3 and V8 (venue
  team). IDs are those in `HANDOVER.md` section 7 and `ROADMAP.md`

## How sprints work

1. One branch per sprint, `sprint-NN-<name>`. A new sprint starts from the
   latest branch named in "Current state", so merging them in order is clean.
   Once sprint N is merged into `main`, sprint N+1's pull request shows only its
   own changes. When `main` moves for another reason (a venue PR, PR #33),
   rebase the open sprint branches on it. A sprint that jumps the queue (10)
   starts from `main` and the others rebase on it. Until PR #33 merges, avoid
   changing how the app imports `src/venue/` so that rebase stays mechanical.
   The review's branch names (`fix/...`, `feat/...`) are superseded by these.
2. A sprint is done when `tsc` is clean, every test passes with `.env.example`
   sourced, `yarn guards` and `yarn build` pass, an independent review has been
   answered, and this file records the outcome.
3. A sprint that hits an outside dependency ships what it can, marks the rest
   **left**, and names who it waits on. It never fakes the missing part.
4. Every sprint updates this file: the table row, its own section, and
   "Current state" above.

## Plan

| # | Branch | Stories | FC | Size | Outside dependency | Status |
|---|---|---|---|---|---|---|
| 0 | `sprint-00-handover` | Handover, AI prompt, backlog, this plan, review | - | S | none | done |
| 1 | `sprint-01-journey-defects` | A1, D6 | 01, 11, 14 | 2 d | none | done, reviewed, awaiting merge |
| 2 | `sprint-02-one-vocabulary` | A2 part 1: Funds, Add funds, Transfer, header, navigation, shared, `TERMS`; inline-copy guard warns | 08, 14 | 3 d | none | done, reviewed, awaiting merge |
| 3 | `sprint-03-indexer-client` | B1 | 09 | 3 d | none (fixture); Q3 to go live | todo |
| 4 | `sprint-04-setup-one-screen` | A3, D1 | 03, 04 | 3 d | Q7; K1 (default applies); V3 for the sponsored path | todo |
| 5 | `sprint-05-get-a-wallet` | A4 | 04 | 2 d | W1 (default applies) | todo |
| 6 | `sprint-06-add-funds-in-place` | A5 | 05 | 3 d | none for this slice | todo |
| 7 | `sprint-07-history-v2` | B3, A2 part 2; inline-copy guard fails | 09, 14 | 3 d | none | todo |
| 8 | `sprint-08-send-to-wallet` | A6 without lost-reply resolution | 06 | 3 d | V8 to close FC-06 | todo |
| 9 | `sprint-09-funds-one-balance` | A7 without USD | 08 | 2 d | none | todo |
| M1 | | **Milestone: the beginner journey is usable end to end, about 14 actions. First internal walkthrough on the reset testnet** | | | | |
| 10 | `sprint-10-adopt-venue-pr33` | R1 (jumps the queue when PR #33 merges) | 09, 16 | 1 to 2 d | PR #33 | blocked |
| 11 | `sprint-11-indexer-transfers` | B2 | 09 | 2 d | Q3, venue handlers in the testnet indexer | todo |
| 12 | `sprint-12-demo-mode` | A9 demo half | 14 | 3 d | none | todo |
| 13 | `sprint-13-remove-legacy` | D3, D2 | 03, 15 | 2 d | none | todo |
| 14 | `sprint-14-advanced-form` | C1 | 12 | 2 d | none | todo |
| 15 | `sprint-15-advanced-controls` | C2 | 12 | 3 d | none | todo |
| 16 | `sprint-16-indexer-trades` | B4 | 09 | 3 d | PR #33, Q8 vector, Q3 | blocked |
| 17 | `sprint-17-home-markets` | A8, markets sort and movers | 11 | 3 d | 24-hour figures need B4 or Q4 | todo |
| 18 | `sprint-18-advanced-speed` | C3 | 12 | 3 d | none | todo |
| 19 | `sprint-19-exit-screen` | D4 | 16 | 3 d | PR #33, halted testnet drill | blocked |
| 20 | `sprint-20-help-usd-charts` | A9 help half, A7 USD, B5 | 14, 08, 10 | 3 d | Q4; B4 for ranges | todo |
| Q | qualification | D5, live-wallet evidence per FC row, accessibility, `UX.md` section 8 test, performance budget | 15, section 4 | 4 to 6 sprints | Ajeesh's infra, testers | todo |

Critical path for O1: sprint 3, then Q3 (a testnet indexer with the venue
handlers), then sprint 11, then PR #33 and an indexer that checks
`outcomes_root`, then sprint 16.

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
checks every statement about it.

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
3. "On their way to your wallet" is now "not ready to collect yet".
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
