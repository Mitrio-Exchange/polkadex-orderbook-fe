# Polkadex Orderbook front end: independent review

> **Note, 2026-11-19 (sprint 10).** Venue PR #33 merged into `main` (`31f96ac`)
> and its diff was checked against what this review says about it (section 0
> item 9, section 7). The review is left as written; these are the corrections:
>
> 1. `outcomes_root`, the 198-byte summary, `exitGate` and the 17 November
>    genesis are all in PR #33 as described.
> 2. Section 2.1: the genesis at `.env.example:327` was indeed the old one
>    (28 October, venue 738a2c5); PR #33 replaced it with
>    `0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7`.
> 3. B4 and section 2.1 say PR #33 brings the file format. It brings the name
>    (`snapshots/<id>/outcomes.scale`), the root (`outcomes_root`) and a pointer
>    to the format (`SCALE(Vec<OutcomeRecord>)`, the venue's `formats.md`
>    section 10). The format's definition and the test window
>    (`docs/outcomes-vectors.json`) stay in the venue repository: Q8 is still
>    half open.
> 4. R1's "198-byte summary decoding wherever the app reads `Snapshots`" needed
>    no change: outside `src/venue` the app reads `Snapshots` only through the
>    runtime's metadata, by field name.
> 5. Ask 4 (section 5): PR #33 answers the genesis and keeps the pallet name;
>    the pallet's start block is not in it. Ask 6: PR #33 wired the dispute
>    hold into the venue service itself.
> 6. Not foreseen here: PR #33 also removed the fee account and treasury share
>    (ruling 84) and lets an account that is another's trading key register
>    (ruling 83). Nothing in the app read the first or refused the second.

Reviewed: `/home/claude/pob`, `main` at `3af42c4`, on 2026-11-18. Nothing in the repo was edited (a `vite build` rewrote the git-ignored `dist/` only).

## 0. Verdict in ten lines

1. The build is healthy: `tsc --noEmit` clean, 197 test files / 3,224 tests pass (197 s), all nine guards pass, production build succeeds.
2. **O1 is not started in code.** `src/lib/indexer` does not exist, there is no IndexedDB use anywhere in `src`, and `INDEXER_URL` is not even a declared env key. History is 100% the gateway's recent window, unlabelled, with no dates on any row.
3. **O2 is met on one screen only**: the Simple buy/sell form and its review/result sheets are good and close to Binance Convert. Everything around it (connect, setup, add funds, funds page, history, send to wallet) still speaks the old two-account, deposit/withdraw/claim language and takes two to three times the target steps.
4. A first-time user needs about **31 to 35 actions across 14 to 15 screens or modal steps and 5 to 6 wallet prompts** to go from connect to funds back in the wallet. The target in UX.md is about 12 actions and 2 to 3 prompts.
5. **O3 is a basic terminal**: limit/market, click-to-fill, cancel, cancel all. No balance, fee, percent sizing, time in force, maker only, keyboard, review preference or market switcher.
6. Rebranding is solid for the product name and colours, weak for the chain name, token symbol and concept words (`TERMS` is used by one file; 29 of 59 non-test component files type their own sentences).
7. Increments 12 to 32 produced about 2,400 lines of recovery code and 3,100 lines of recovery tests. That work is careful and correct in spirit, but it was built before the main path was simple, and it added many expert-level sentences ("archive node", "trading node", "chain height") to screens a beginner reaches.
8. Top security items: device trading keys are stored with an empty password and the seed phrase is shown and copyable in clear text; there is no Content-Security-Policy anywhere; a dormant Google Drive key-backup path contradicts the decentralisation rule.
9. I could not read venue PR #33 (GitHub access to the repo is not enabled in this session), so every statement about `outcomes_root`, the 198-byte summary, `exitGate` and the 17 Nov genesis is from the brief, not from the diff. `main` has none of them: `src/venue/exit.ts` reads only `snapshot_id`, `balance_root`, `last_ingress_nonce` (exit.ts:28).
10. Recommended order: fix the journey defects and vocabulary now, build the indexer client against a fixture now, then one-step setup, in-place add funds and a single send-to-wallet flow. 20 sprints are laid out in section 5; 13 can start without anyone else.

---

## 1. State map

Legend: **Works** = real path, exercised by tests. **Partial** = real but missing acceptance. **Stub** = renders but does nothing real. Coverage is what the repo's tests touch, not live-wallet evidence (there is none recorded for any row).

### 1.1 Routes (src/App.tsx)

| Route | Screen | Status | Notes | Tests |
|---|---|---|---|---|
| `/` | redirect to `/markets` | Works | UX.md 1 specifies a **Home** with prices, a Buy card and holdings. It does not exist (App.tsx:104). | none |
| `/markets` | `pages/Markets.tsx` (189 lines) | Partial | List, search, favourites, tour card. No sort, gainers/losers, sparklines. All strings inline. | No page test. Helpers tested (`tickerDisplay`, `favourites`, `tour`). |
| `/trading/:id` Simple | `features/simpleTrade/*` | Works | Spend-first, chips, live estimate, review, result, price guard, set-my-price, waiting trades, stop a waiting trade, recent prices. Best part of the app. | Strong: `SimpleTrade.test`, `SetPriceTrade.test`, `WaitingTrades.test`, `CancelRecovery.test`, `RecentPrices.test`, `messages.test`, `simpleQuote.test`, `Trade.drafts/readiness/unknown.test`. |
| `/trading/:id` Pro | `pages/Trade.tsx` ProTerminal | Partial | Chart, 12-level book, recent trades, limit/market form, open orders, cancel, cancel all. Missing most of UX 2.3. | `Trade.pro.test` (94 lines), `OrderbookSide.test`, `CancelOrderButton.test`, `clickToFill.test`. |
| `/swap` | `pages/Swap.tsx` (60 lines) | Works | "Buy coins": list of markets linking to Simple. No simulation left. | `Swap.test`. |
| `/wallet` | `pages/Wallet.tsx` | Partial | Funding and Trading panels side by side. Violates P1 by design. All strings inline. | No page test; `overview.test`. |
| `/wallet/deposit` | `pages/Deposit.tsx` DepositChoices | Works | "Where are your coins now?" three choices. In the copy deck. | `AddFunds.flow.test`. |
| `/wallet/withdraw` | `pages/Deposit.tsx` WithdrawChoices | Stub-like | A two-step instruction card ("Move", then "Bridge"). No "Send to wallet" flow exists. Strings inline. | none |
| `/wallet/transfer` | `pages/Transfer.tsx` (400 lines) | Works | Both directions, exact Max, fee quote, remainder preview, deposit recovery, recovery file, node choice. Very thorough, very dense. | Strong: `Transfer.fees/gate/native/recovery.test`, plus about 15 lib tests. |
| `/wallet/bridge` | `pages/Bridge.tsx` (443 lines, lazy) | Partial | Hyperbridge in and out. Outbound still carries `TODO(hft-migration)` on the extrinsic name (lib/hyperbridge/substrateToEthereum.ts:70). 16 `console.log` calls in the two hyperbridge senders. | No page test. Fee maths tested (`lib/bridge`, `lib/hyperbridge`). |
| `/wallet/activity` | `pages/History.tsx` (307 lines) | Partial | Five tabs from the gateway's recent window. No date column, no fee, no total, no coverage label, no paging. CSV exports visible rows. | `History.test` (149 lines). |
| `/wallet/accounts` | `pages/TradingAccounts.tsx` (575 lines) | Works | Device keys, limits, removal with receipts, encrypted backup export/import, removal recovery file, node choice. | `TradingAccounts.test`, `DevicePermissions.test`, `RemovalRecoveryFile.test`, many lib tests. |
| `/rewards` | `pages/Rewards.tsx` | Stub | "Coming soon" or three cards of hyphens. Tells the user about `ENABLE_LMP` (Rewards.tsx:38). In the mobile nav (nav.ts:60). | none |
| `/faucet` | `pages/Faucet.tsx` (351 lines) | Works (testnet) | Key stays server-side via proxy. Strings inline. | `lib/faucet` tests only. |
| `/legal`, `/terms`, `/privacy` | `pages/Legal.tsx` | Works | | `legal.test`, `LegalLinks.test`. |
| Connect modal | `features/connect/ConnectWallet.tsx` (400) + `DeviceSetup.tsx` (140) | Works | Extension, account, trading account, device limits form, review, done with seed phrase. Half the strings inline. | `ConnectWallet.test`, `DeviceSetup.test` (79 lines). |
| Settings modal | `components/layout/SettingsPanel.tsx` | Partial | Theme and up/down colours work. Language select is a dead control (SettingsPanel.tsx:17). | none |
| Exit (P7, FC-16) | none | Missing | `src/venue/exit.ts`, `chain.ts`, `claims.ts` are not imported by anything the app renders. | venue unit tests only. |
| Help, Status, This device menu | none | Missing | Account menu has Wallet, Settings, Disconnect only (Header.tsx:92-97). | none |

### 1.2 Modules

| Module | Size | Status |
|---|---|---|
| `src/venue/` (venue team) | 35 files | Not reviewed for change. 20 non-venue-service files import it directly (9 in `core/hooks`, 8 in `lib/account`, 2 pages, 1 component), against ARCHITECTURE.md 5 "Screens never import it directly". |
| `src/core/utils/orderbookService/venue/` | 47 files | The service layer: mapping, funds, device registration, readiness, receipts, recovery nodes. Well tested (one test file per module). |
| `src/core/hooks/` | 69 files | Mix of new venue hooks and old Mitrio/OFE hooks. See dead code below. |
| `src/core/providers/` | about 60 files | Inherited provider tree (profile, session, settings, subscription, withdraws, connectWallet at 611 lines). Carries old notification copy and Google Drive wiring. |
| `src/lib/trade`, `src/lib/amount`, `src/lib/wallet`, `src/lib/account` | 87 files | Pure, import-free logic with tests. This is the strongest engineering in the repo. |
| `src/lib/indexer` | 0 files | **Does not exist.** Named in ARCHITECTURE.md 1, 4, 5 and CLAUDE.md. |
| `src/copy/` | 23 decks, 1,039 lines | Covers Simple, setup, add funds, recovery flows. Checked by `copy.test.ts` (explicit import list, so a new deck is unchecked until someone adds it). |
| `src/lib/chart` + `PriceChart` | 8 files | Datafeed (UDF) client for Pro chart; needs `SERVER_BASE_URL` (Q4). Simple's `RecentPrices` reads the gateway directly. |
| `src/lib/hyperbridge`, `components/bridge` | 16 files | EVM stack confined to the Bridge chunk (guard passes). |
| `src/i18n.ts` | 1 file | i18next initialised with empty resources. Zero `t()` or `useTranslation` calls in `src`. Dead weight. |

Recovery investment (increments 4 to 32), counted by file name: 2,387 non-test lines and 3,091 test lines, about 6.5% of the 36,474 non-test lines and 12% of the 24,945 test lines.

### 1.3 Dead code and leftovers

Unreachable from `main.tsx` (static import graph, tests excluded): 13 files, 1,346 lines.

- `src/core/validations/index.ts` (344) and `marketConfig.ts` (189): old formik/yup schemas. `formik` and `yup` are imported only here.
- `src/format/` (3 files, 187 lines), `src/shims/next-navigation.tsx` (51), `src/core/index.ts`, `src/core/helpers/noop.ts`, `src/lib/hyperbridge/useEvmTokenBalance.ts` (130).
- `src/venue/exit.ts`, `chain.ts`, `claims.ts`: reachable only from venue tests (venue team's; noted, not a proposal to edit).

Reachable but unused or legacy:

- Hooks exported and never called: `useLimitOrder`, `useMarketOrder`, `useOrderbookTable`, `useExtensionAccountFromBrowserAccount`.
- Google Drive key backup: `useConnectGoogle`, `useGoogleTradingAccounts`, `useImportGoogleAccount`, `useRemoveGoogleTradingAccount`, wired in `connectWalletProvider/index.tsx:166-170, 318-376`, env keys `GOOGLE_API_KEY`, `GOOGLE_CLIENT_ID` (envKeys.ts:72-73). No UI calls it, but ConnectWallet.tsx:388 still tells users "File and Google Drive import are also supported via the account menu".
- `core/constants/notifications.ts`: OFE-era copy and links. `href: "/transfer/PDEX"` (lines 127, 136) matches no route and falls to the `/markets` catch-all; `"/history?tab=openOrders"` and `"?tab=orderHistory"` (lines 32, 44, 61, 79) name tabs that do not exist (`open`, `orders`), so History opens on the wrong tab.
- `ocex` vocabulary in comments of 6 files; `lib/export/csv.ts:87` names every download `mitrio-...csv`.
- `.npmrc` comment refers to `aws-amplify` and `@mitra/*`, neither installed.
- Dependencies with zero imports in `src`: `styled-components`, `styled-system`, `lodash`, `friendly-username-generator`, `d3-array`, `d3-time-format`. `i18next`, `react-i18next`, `i18next-browser-languagedetector`, `i18next-http-backend` serve only the empty `i18n.ts`.
- `/rewards` (liquidity mining) is an OFE feature with no venue counterpart.

### 1.4 Build facts

- Main chunk `index-*.js` 2,797 kB (916 kB gzip). Bridge chunk 3,562 kB (936 kB gzip), lazy. A phone on a slow link downloads about 1.5 MB gzip before first paint. No performance budget is recorded (FC section 4 item 4).
- CI (`.github/workflows/ci.yml:31-34`) runs only 4 of the 9 guards. `check-dashes`, `check-bundle-scope`, `check-brand-assets`, `check-doc-paths` and `check-bash32` run only if someone runs `yarn guards` locally.

---

## 2. Assessment against the objectives

### 2.1 O1: no central database, history from the chain via the indexer

**Status: design agreed, zero front-end code.**

| Requirement (ARCHITECTURE.md) | Evidence |
|---|---|
| `src/lib/indexer` GraphQL client | Directory absent. |
| Browser cache in IndexedDB per genesis and account | No `indexedDB` reference in `src`. Persistence today is `localStorage` only (order and cancel journals, device setup, deposit recovery). |
| `INDEXER_URL` env key | Not in `src/config/envKeys.ts` or `.env.example`. The only "indexer" key is `BRIDGE_INDEXER_URL` (envKeys.ts:99). A stale `SUBQUERY_URL` sits in the local `.env`. |
| "Your trades" merged from gateway and indexer, deduped by `seq:makerOrder:takerOrder` | `useTradeHistory.ts:48` returns `venueService().account(trader).trades()` and nothing else. |
| Recent-window label ("Showing your latest 500 trades") | Not rendered. History.tsx shows rows with no statement of coverage. Only Deposits has a hint in its empty state (History.tsx:235). |
| Cached list shows its age | No age anywhere in History. |
| CSV of the requested range | `ExportCsvButton` exports the rendered rows (History.tsx:140-152, 196-207). |
| Verify fills file against the signed root | Nothing. `main`'s venue layer has no `outcomes_root` (not present in `src/venue/*.ts`). |

What is good for O1 already: no code path writes history to a server of ours; the gateway is used for live data; deposits and device removals are verified against finalised chain data by the recovery flows; the IPFS build and hash routing exist.

What can be built now without the venue or the host: the client, the cache, cursor paging, health (`_metadata`), transfers (deposit and claim events exist on the testnet pallet today), the merge and dedupe logic, the coverage label, the History screen rebuild, all against a recorded GraphQL fixture. What needs others: the real URL (Q3), the venue handlers in `orderbook-addons/subquery-indexer`, and the fills/outcomes file format and root field from PR #33.

Risk to flag: INDEXER.md section 1 says the handler author must work "from the current pallet's event list, not this table", and the testnet was reset on 17 Nov. The indexer start block and genesis in any deployed config must be re-derived; `.env.example:327` still carries a genesis I could not confirm as post-reset.

### 2.2 O2: Binance-parity ease, fifth-grade words

**Status: Simple trade passes. The journey around it does not.**

#### The beginner journey as built, counted

"Action" = a click, a typed field, or a wallet prompt. "Screen" = a route or a distinct modal step/sheet.

| Leg | Path in code | Actions | Screens | Wallet prompts | Target (UX.md) |
|---|---|---|---|---|---|
| A. Connect and get set up | Connect Wallet button -> pick extension -> (extension authorises) -> pick account -> "Trading account" step, press "Set up or check this device" -> setup form (pair, per-trade limit, total limit, who pays) -> "Review device access" -> "Confirm in my wallet" -> done screen with seed phrase -> "Start trading" | 9 to 11 | 6 modal steps | 2 to 3 (authorise, then 1 or 2 for setup) | 3 actions, 1 prompt, batched with first deposit (UX 3.1) |
| B. Add funds (coins already in the wallet) | Simple "Add funds" -> "Where are your coins now?" -> "In this wallet" -> Transfer form (amount is prefilled) -> "Move to trading" -> wallet -> result panel -> find your own way back to the market | 6 | 3 pages | 1 | 2 actions, 1 prompt, then "the buy continues by itself" (UX 3.1 step 6) |
| C. Buy | type amount -> Buy -> review sheet -> Buy -> result -> Done | 4 | 1 page + 2 sheets | 0 | Same. **At parity.** |
| D. See result | Result sheet shows headline and checked balances (ResultBalances) | 0 | 0 | 0 | At parity. |
| E. History | nav "Activity" -> tab "Trade History" | 2 | 1 | 0 | 1 action. Rows lack date, total and fee. |
| F. Send back to wallet | nav Wallet -> "Withdraw" -> "Withdrawing takes two steps" page -> "Move" -> Transfer form (coin, amount) -> "Move to funding" -> wallet signs a message -> "The trading node received your request" -> "View transfers" -> Withdrawals tab -> wait while "settling" -> "Claim" -> wallet transaction with a native-token fee | 10 to 12 | 4 pages | 2 | 3 actions, 1 prompt, no fee, no claim (UX 3.3) |
| **Total** | | **about 31 to 35** | **14 to 15** | **5 to 6** | about 12, 2 to 3 prompts |

#### Where a fifth grader gets stuck, in order

1. **No wallet.** The sheet says "No wallet extension detected. Install Talisman, SubWallet, Nova or Polkadot.js, then reload." (ConnectWallet.tsx:180). No links, no "I have one now", no phone path, no WalletConnect for the trading wallet. Dead end. UX 3.1 step 2 and FC-04 are unmet.
2. **"Trading account" step.** "Select a trading account or create a new one." (ConnectWallet.tsx:282). The user has never heard of a trading account, and P1 bans the phrase outside Settings. For a first visit this step has nothing to select; it should not exist.
3. **The device limits form.** Four decisions before a first trade: "Trading pair" (a select), "Most per trade", "Total trade limit", "Who pays for setup?". Help text includes "Trade requests that pass the rules count, even if nothing is bought or sold" and "Access ends after 90 time windows for trades". Each sentence passes the word-count check; the concept does not pass a ten-year-old. Decision D7 says the defaults are fixed (USDT markets, 1,000 per order, 5,000 a day, 90 days), so a beginner should see one review screen, with "Change limits" behind a link.
4. **One pair only.** `buildDeviceScope` writes `markets: [market]` (lib/account/deviceScope.ts:30). A user who sets up on PDEX/USDT and then opens BTC/USDT gets "This key cannot trade this pair. Choose an allowed pair or check this device." (copy/deviceTrade.ts). D7 says "each device trades only USDT markets". This is the single most likely place a real beginner is blocked after a successful first trade. Whether the pallet accepts several markets in one scope needs a one-line answer from the venue team; `ScopeInput.markets` is an array.
5. **The seed phrase screen.** Twelve words in clear text with a copy button and "Back up this recovery phrase" (ConnectWallet.tsx:345-355). Binance never shows this. It is also a security problem (section 3.2).
6. **Sent to the wrong market.** `finish()` always navigates to the configured landing market (ConnectWallet.tsx:135), discarding the market and amount the user came from. FC-04 says to preserve both.
7. **"Wallet" with two balances.** "Your funding account holds deposits. Your trading account holds what you can trade." (Wallet.tsx:44), panels "Funding" and "Trading", buttons "Deposit", "Withdraw", "Transfer", column "In orders". UX-LEARNINGS section 6 calls the two-account model "the hardest thing to explain"; PRODUCT P1 forbids these words. FC-08 records this as open.
8. **Add funds lands on a page called "Transfer"** with a "Funding to Trading / Trading to Funding" switch and an "Asset" field (Transfer.tsx:68, 249, 263), and ends with links to "View your funds" and "View transfers", not back to the buy (TransferResult.tsx:52-54). The Simple form itself warns "Leaving this trade page clears its drafts" (copy/deviceTrade.ts `draft`).
9. **Sending money back.** There is no "Send to wallet" anywhere in the UI (the term exists only in `copy/terms.ts:11`). The Withdraw page tells the user the only exit is a bridge to another chain (Deposit.tsx:143-170), which is wrong for someone who just wants coins back in the same wallet. The real path ends in a manual "Claim" that costs a native-token fee the user may not hold.
10. **History.** Tabs read "Open Orders, Order History, Trade History, Deposits, Withdrawals" (History.tsx:26-32), all on the never-say list in UX 6.1. No date on any row.
11. **Vocabulary drift inside the good part.** The toggle says "Simple / Pro" (Trade.tsx:282-283) while the link under the form says "Advanced view" (`TERMS.advancedView`). Nav says "Wallet" and "Activity" where UX.md 1 says "Funds" and "History".

#### Parity scoring against PRODUCT.md section 5 (today, not target)

| Row | Today |
|---|---|
| See prices without an account | Met |
| Find a coin (search, favourites, sort, gainers) | Partial: search and favourites only |
| Coin page with chart ranges | Partial: recent-trade trace only |
| Buy with a stablecoin, quick amounts, preview, receipt | **Met** |
| Buy at my price | Met in code (increments 24-25) |
| See what I own, one balance, total in USD | Not met |
| Add funds | Worse: 6 actions, 3 pages |
| Add from another network | Partial, unqualified |
| Withdraw | Much worse: 10+ actions, 2 prompts, manual claim |
| Track a transfer | Partial: only while the page is open (copy `scope`: "These details are not saved after you leave or reload") for withdrawals |
| Export history | Partial: visible rows of a recent window |
| Help | Missing |
| Language | Dead control |

#### On the recovery investment (increments 12 to 32)

Candidly: the engineering is good and the instinct (never fake success, never replay an uncertain write) is right for a non-custodial product. But the order was wrong for O2.

- Roughly 20 increments hardened what happens when a reply is lost, while the path with no lost reply still asks a newcomer for a trading pair and a rolling limit, and still has no "Send to wallet".
- The recovery UIs surface on beginner screens: `OrderRecovery` is mounted at the top of Trade and History (Trade.tsx:100, History.tsx:45), `DepositRecoveryFile` sits at the top of the add-funds form (Transfer.tsx:243), and the copy decks for these flows introduce "trading node", "archive node", "chain records", "recovery file", "Web Locks". These are correct words for an expert and noise for a ten-year-old. They should collapse to one line ("We are still checking your last trade. See details.") with the machinery behind it.
- FEATURE-COMPLETION.md section 5 itself says "Keep V1/D1 and FC-09 on the critical path rather than postponing history until all UI polish is done", and then 12 more increments were spent elsewhere. The plan of record was right; the execution drifted.
- None of it has live-wallet evidence. Every row in ROADMAP Phase A ends "live wallet ... qualification remains". Thirty-two increments of unqualified code is a growing integration risk, especially across a testnet reset.

Recommendation: freeze new recovery features until legs A, B, E and F of the journey are at target and FC-09 has its first slice. Keep what exists; demote its UI.

### 2.3 O3: Advanced view

**Status: usable for a simple limit order; not yet "fast for a seasoned trader".**

Present: view toggle remembered per origin (`lib/trade/viewPreference`), separate drafts per view, chart (if datafeed configured), order book 12 levels a side, click-to-fill with screen-reader announcement, limit and market, total, open orders with cancel and cancel all for the market, readiness and signing gate shared with Simple.

Missing against UX 2.3 / PRODUCT 5.4 / FC-12:

- No available balance on the form, no fee rate, no percent chips or slider (Trade.tsx:423-447).
- No time in force, maker only or expiry, although the service supports them (ROADMAP Phase A row 8).
- No keyboard shortcuts, no book grouping, no side-by-side forms, no "place without review" preference (Pro currently has no review at all, the opposite default from the spec).
- Market selector is a `<select>` with exactly one `<option>` (Trade.tsx:260-266): a trader cannot change market from the terminal.
- Bottom panel has "Open orders" and a "Balances" tab that is only a link to the wallet (Trade.tsx:624-631). No order history, trade history or funds tabs.
- Success feedback is a toast "Order placed" (useCreateOrder.ts:37) plus an OFE notification; a partial or zero fill of a market order is not distinguished here the way Simple does it.
- Stop-limit and OCO wait on venue ask V4.

### 2.4 Rebrandability

| Item | Claim (REBRANDING.md) | Reality |
|---|---|---|
| Product name | One file, guarded | **True.** `check-brand.sh` passes; `index.html` uses build-time tokens. |
| Old names never return | Guarded | **Leak:** `mitrio-` in every CSV file name (lib/export/csv.ts:87). The guard pattern is case-sensitive `Mitrio` and `mitrio\.exchange` (check-brand.sh:33), so lowercase `mitrio-` passes. It is in the production bundle. |
| Chain name | `CHAIN.name` only, checked by `brand.test.ts` | **False.** "Polkadex" is typed in `lib/chain/connectionStatus.ts:132` (a user-facing banner), `lib/hyperbridge/substrateToEthereum.ts:96` (`web3Enable("Polkadex Bridge")`, what the wallet shows) and `:127`, `core/helpers/getChainFromTicker.ts:28,40`, `config/bridge.ts:82`. No guard covers it. |
| Token symbol | Env per deployment | **Partly false.** "PDEX" is typed in `core/constants/index.ts:9-10, 37, 51` (user-facing errors), `core/helpers/isAssetPDEX.ts`, `signAndSendExtrinsic.ts:23`, `config/bridge.ts:88-90`, `pages/Bridge.tsx:44` (`AUTOSWAP_PDEX`), notifications. |
| Colours | Tokens in `index.css` | Mostly true. `lib/chart/theme.ts:23-28` repeats six hex values as fallbacks; a rebrand that forgets them gets a chart in the old colours when CSS variables are unreadable. |
| Concept words | `TERMS`, "one line" | **False.** `TERMS` is imported by one file (`copy/simpleTrade.ts`). "Add funds" is retyped in `copy/addFunds.ts:2` and `copy/buyCoins.ts:8`; about 10 string literals across `src` retype term phrases; the nav labels live in `lib/routes/nav.ts:56-76`. |
| Any sentence | The copy deck | **False for half the app.** 29 of 59 non-test `.tsx` files import nothing from `@/copy`, including Wallet, Markets, Bridge, Faucet, Rewards, Header, AppShell, Settings, UnlockModal, ReadyToClaim, NotificationsPanel, ConnectionBanner, TourCard. Plus `lib/account/lockState.ts`, `lib/wallet/transfer.ts`, `lib/wallet/claims.ts`, `lib/onboarding/tour.ts`, `core/constants/notifications.ts`. |
| Logo | One component plus guard | True. |

Rebrand effort today: name and colours, one hour. Chain or token change, or renaming "Add funds" to "Deposit": a sweep, exactly what the document promises to avoid.

---

## 3. Defects

Severity: **H** blocks a user or risks funds/keys, **M** misleads, **L** polish.

### 3.1 Correctness

| # | Sev | Defect | Evidence |
|---|---|---|---|
| C1 | H | Device scope allows one market only; trading any other market is refused after setup. Contradicts D7. | lib/account/deviceScope.ts:30; copy/deviceTrade.ts `pair` |
| C2 | H | After setup the success notification links to `/transfer/PDEX`, which matches no route and silently lands on `/markets`. | core/constants/notifications.ts:127, 136; App.tsx catch-all |
| C3 | M | Order notifications link to `?tab=openOrders` / `?tab=orderHistory`; valid tabs are `open`, `orders`. History opens on the wrong tab. | notifications.ts:32, 44, 61, 79; History.tsx:26-36 |
| C4 | M | Pro market selector has a single option; it cannot change market. A control that does nothing (learnings 5.8a). | pages/Trade.tsx:260-266 |
| C5 | M | Connect always ends on the configured landing market, dropping the user's market and typed amount. | ConnectWallet.tsx:131-136 |
| C6 | M | "You need a trading account first. One is created the first time you trade." is false; it is created in the connect flow. | lib/wallet/transfer.ts:116 |
| C7 | M | ConnectWallet says file and Google Drive import are in "the account menu"; the account menu has Wallet, Settings, Disconnect. | ConnectWallet.tsx:388; Header.tsx:92-97 |
| C8 | M | Language select does nothing (uncontrolled, no handler, no resources). | SettingsPanel.tsx:17-22; i18n.ts |
| C9 | M | The Withdraw page states the only way out is a bridge; a same-chain return to the wallet needs only step 1 plus a claim, which the page never mentions. | pages/Deposit.tsx:140-172 |
| C10 | M | History rows have no timestamp; "newest first" is asserted in the subtitle but cannot be checked by the user. CSV has no date column either. | History.tsx:44, 145, 199, 289 |
| C11 | L | Transfer result offers no way back to the trade that asked for the funds. | components/wallet/TransferResult.tsx:52-54 |
| C12 | L | Tour copy says "Your trading account signs it" and describes one or two signatures in protocol words. | lib/onboarding/tour.ts:151, 169 |
| C13 | L | `copy.test.ts` checks an explicit list of decks; a new deck is silently unchecked. | src/copy/copy.test.ts:4-27 |
| C14 | L | CI runs 4 of 9 guards, so an em dash or an EVM import in the main chunk can merge. | .github/workflows/ci.yml:31-34 vs package.json `guards` |

### 3.2 Security

| # | Sev | Finding | Evidence | Fix direction |
|---|---|---|---|---|
| S1 | H | **Device trading key stored with an empty password.** Setup and seed import both pass `password: ""` to the local keyring. The key sits in `localStorage` encrypted with a known passphrase, so any script on the origin, or any extension with page access, can sign trades within the device's limits. | ConnectWallet.tsx:160, 330; useAddProxyAccount.ts:97, 163; UnlockModal.tsx:15-17 (tries "" first) | Either accept this explicitly as the D7 threat model (limits, cannot withdraw) and say so in ARCHITECTURE.md, or generate a non-extractable WebCrypto key / require a passphrase. Do not leave it implicit. |
| S2 | H | **UnlockModal tells the user "Your trading key is encrypted on this device"** while the default key has no password. A security promise that is not true in that state (P9). | UnlockModal.tsx:90 | Reword, or make it true (S1). |
| S3 | H | **Seed phrase rendered in clear text with a one-click copy to the clipboard** at the end of setup, with no warning and no confirmation. Clipboard managers and other tabs can read it; shoulder surfing on a phone. The encrypted-backup export in TradingAccounts already exists and is the safer path. | ConnectWallet.tsx:343-357 | Remove the phrase from the done screen; offer "Save a backup file" (existing flow) instead. |
| S4 | H | **No Content-Security-Policy, no frame-ancestors, no nosniff, no Referrer-Policy** in `index.html`, the nginx example, or the IPFS HTML. For an app holding a signing key in `localStorage`, CSP is the main XSS backstop and clickjacking protection. The hosted build also loads Google Fonts CSS from a third party with no integrity. | grep finds none in repo outside node_modules; deploy/nginx.conf.example:48-93; index.html:52-58 | Add headers to nginx example; add a `<meta http-equiv>` CSP in the IPFS build (connect-src from VENUE_* settings); self-host the fonts. |
| S5 | M | **Dormant Google Drive key backup.** Code to upload trading-key JSON to a user's Google Drive is still wired into the connect provider behind a feature flag and two env keys. FEATURE-COMPLETION section 3: "No recovery or convenience feature may upload a seed, private key or reusable signed request to a hosted account service." | connectWalletProvider/index.tsx:166-170, 318-376, 441-458; useAddProxyAccount.ts:165; envKeys.ts:72-73 | Delete the four hooks, the provider wiring and the env keys. |
| S6 | M | **Seed import with no password and a generic name.** "Advanced: import / recovery options" accepts a phrase and stores it with `password: ""`. Same exposure as S1 for an imported key that may have wider or older scope. | ConnectWallet.tsx:149-170 | Same as S1; at minimum check the key's on-chain scope and show it before storing. |
| S7 | M | **Banned promise in live copy:** "Don't worry your funds are safe." Outside the copy deck, so the promise guard cannot see it. | core/constants/notifications.ts:134 | Delete with the legacy notifications. |
| S8 | L | 25 `console.log` calls outside tests, 16 in the bridge senders, logging addresses and transfer parameters to the console (and to Sentry breadcrumbs if a DSN is set). | lib/hyperbridge/ethereumToSubstrate.ts, substrateToEthereum.ts | Remove; the telemetry privacy tests do not cover console breadcrumbs for these. |
| S9 | L | Key storage and wallet providers come from `@aksumite/*` 1.0.0 packages (GPL-3.0-only, public registry, single publisher). Supply-chain and licence exposure for the most sensitive code path. | package.json; node_modules/@aksumite/local-wallets/package.json | Decide: vendor and audit, or replace with `@polkadot/ui-keyring` directly. Confirm GPL-3.0 is compatible with the intended licence. |
| S10 | info | Good: no `dangerouslySetInnerHTML`, `innerHTML` or `eval` in `src`; `GATEWAY_SECRET` and `FAUCET_API_KEY` stay in the Node proxy (checked: the secret value from `.env` is absent from `dist/`); `.env*` ignored; shared IPFS path gateways are detected (`config/hosting.ts:9`); recovery node URLs are scrubbed from Sentry (tests exist); withdrawals are signed by the wallet, not the device key. |

### 3.3 Copy violations

Sentences typed outside `src/copy` (rule: "No sentence typed in a component"). Representative, not exhaustive; counts are approximate matches per file.

| File | Count | Examples |
|---|---|---|
| pages/TradingAccounts.tsx | 10+ | password and import prompts |
| features/connect/ConnectWallet.tsx | 10+ | "Connect Wallet" (43), "No wallet extension detected..." (180), "Choose account", "No accounts shared from this wallet. Open the extension and grant access, then reload.", "Select a trading account or create a new one." (282), "Back up this recovery phrase..." (345), "Deposit later" (361), "Enter a valid 12/24-word recovery phrase" |
| pages/Faucet.tsx | 9 | all |
| pages/Bridge.tsx | 8 | all |
| pages/Wallet.tsx | 7+ | "Your funding account holds deposits..." (44), "Deposit", "Withdraw", "Transfer between them" (119), "Trading accounts and backups" (131), "No assets yet. Deposit to get started." (164) |
| pages/History.tsx | 7+ | tab labels (26-32), "Your orders, trades and transfers - newest first" (44), "No open orders", "No recent deposits. Older deposits are on chain." (235) |
| pages/Rewards.tsx | 7 | "Liquidity-mining and trading rewards", "(ENABLE_LMP)" |
| pages/Trade.tsx | 6+ | "Simple", "Pro", "Last", "24h Volume", "Order book", "Recent trades", "Limit", "Market", "Total", `purpose="place this order"` (476), "Your funding and trading balances are on one screen." (627), "The Pro terminal" |
| pages/Transfer.tsx | 4 | "Transfer" (68), "Between your funding account and your trading balance..." (69), "Funding to Trading" (249), "Choose a funding account in the connect menu before moving funds." (369), the footer about Bridge |
| pages/Deposit.tsx | 5 | whole WithdrawChoices block (140-172) |
| pages/Markets.tsx | 4 | "Every pair on ... Self-custodial, on ..." (85), "Search pair" (92), "No markets are listed yet." |
| pages/_shared.tsx | 2 | "Your account, balances and trading history appear here once connected." (31), "Connect Wallet" (32) |
| components/wallet/ReadyToClaim.tsx | 4 | "A withdrawal is settling", "The engine is processing it..." (64-70), "ready to claim" |
| components/account/UnlockModal.tsx | 3 | (90) |
| lib (not components, but user-facing) | many | lib/account/lockState.ts:46, 53; lib/wallet/transfer.ts:29-37, 63, 116; lib/wallet/claims.ts:144-145; lib/onboarding/tour.ts:147-172; lib/chain/connectionStatus.ts:132; core/constants/notifications.ts (all); core/constants/index.ts:37, 51 |

Jargon on the never-say list (UX 6.1) shown to Simple-path users: about 75 string literals contain "trading account", "funding account", "main account", "proxy account" or "extrinsic" outside tests and `src/venue`. Also "deposit", "withdraw", "claim", "signature", "sign", "extension", "settling", "engine", "on chain", "open orders".

Inside the copy deck, sentences that pass the automated checks but not a fifth grader: `deviceSetup.rollingHelp`, `window`, `unknownTime`, `endHeight` ("Access ends at chain height"), `windowSize` ("Chain steps in each time window"), `checking` ("Checking chain records..."), `noLocks` ("Use a browser with Web Locks"); `transferProgress.requested`, `applied`, `reported` ("trading node"); `deviceTrade.unlinked`, `unregistered`, `node`. The JARGON list in `copy/check.ts:24-30` does not include "node", "chain", "key", "pair", "sponsor", "on chain".

Dashes: `check-dashes` passes; I found no em or en dash in `src` or `docs`. Non-ASCII that may matter to a strict reviewer: the ellipsis character in `lib/format.ts:2`, Markets.tsx:92, ConnectWallet.tsx:377; emoji in SettingsPanel.tsx:41-42, notifications.ts:123, substrateToEthereum.ts:22; box-drawing characters in substrateToEthereum.ts:94.

Product name casing: "Connect Wallet" (three places) versus `TERMS.connectWallet` "Connect wallet".

### 3.4 Unknowns rendered as values

| # | Where | What is shown | Evidence |
|---|---|---|---|
| U1 | `num()`, `usd()`, `pct()` | `undefined`, `null` or NaN become "0", "$0.00", "0.00%". This is the formatter behind every History row, Pro open orders, the Pro order book and recent trades, ReadyToClaim and BridgeFees. | lib/format.ts:6, 12, 18; call sites History.tsx:108-109, 167-168, 213-214, 301; Trade.tsx:354-356, 602-603; OrderbookSide.tsx:39-41; ReadyToClaim.tsx:112; BridgeFees.tsx:47, 62 |
| U2 | Order status | A missing status is shown as "OPEN". | Trade.tsx:604; History.tsx:110 |
| U3 | Pro recent trades colour | A trade with no `price_change` is painted green (`(t.price_change ?? 0) < 0 ? down : up`). The same bug was fixed for tickers and left here. | Trade.tsx:353 |
| U4 | History coverage | A gateway window is presented as "Order History" / "Trade History" with no statement that older rows exist. "No trades yet" can be false. | History.tsx:186, 28-29 |
| U5 | Pro market orders | Sent with `price: "0"`; the button, total and toast give no estimate of what it will cost. Total shows "-". | Trade.tsx:410, 446 |
| U6 | Deposit address | Empty address rendered as "-" inside the copy box, with a live Copy button that copies an empty string. | Deposit.tsx:113-116 |
| U7 | Rewards | "- PDEX", "-", "-" as values when enabled. | Rewards.tsx:21-30 |
| U8 | Simple header | When the last price is unknown the price area is blank rather than "not known yet" (acceptable, but P5 prefers the words). | SimpleTrade.tsx:196-199 |

---

## 4. Release backlog

Sizes: S up to 1 day, M 1 to 3 days, L 3 to 5 days (split across sprints). "Now" = no external dependency.

### Epic A: the beginner journey works end to end (O2)

| Story | FC | Acceptance criteria | Size | Depends on | Now? |
|---|---|---|---|---|---|
| A1. Fix journey defects | FC-01, FC-11, FC-14 | C2, C3, C4, C5, C6, C7, C8 fixed with tests; `/rewards` removed from nav; U1-U3, U6 fixed (`num` returns the unknown figure, never "0"; status and colour unknown-safe); CSV file name from `BRAND`; brand guard pattern made case-insensitive and passing. | M | none | Yes |
| A2. One vocabulary | FC-08, FC-14 | Nav reads Home, Markets, Trade, Funds per UX 1 (History inside Funds); toggle reads Simple / Advanced; every string in Wallet, Deposit, Transfer, History, Header, `_shared`, ConnectWallet, UnlockModal, ReadyToClaim, tour, lockState, transfer.ts, claims.ts comes from `src/copy` and passes `copyProblems`; `TERMS` is the only place "Add funds", "Send to wallet", "Connect wallet" are typed; legacy `notifications.ts` strings replaced; a new guard fails on a JSX text node or string prop of 3+ words outside `src/copy` in `pages`, `features`, `components`; `copy.test.ts` globs `src/copy/*.ts`. | L | none | Yes |
| A3. One-screen setup | FC-03, FC-04 | First visit: after choosing the account the user sees one review ("This device can trade USDT markets, up to 1,000 USDT a trade and 5,000 USDT a day, for about 90 days") and one button. "Change limits" opens today's form. No "trading account" step unless a usable or elsewhere key exists. Scope covers all listed USDT markets (or the venue's wildcard). No seed phrase on the done screen; "Save a backup file" offered. Returns to the originating market with the Simple draft intact. Wallet opens at most the number of times P2 states. | L | Venue answer: may `scope.markets` hold several markets or a wildcard, and the max count. Sponsored path qualification needs the deployed sponsor (V3). Direct path needs none. | Yes for direct path |
| A4. Get a wallet | FC-04 | No wallet found: sheet names two wallets with links, three plain steps, "I have one now" re-runs discovery without reload. On a phone: deep link into each wallet's in-app browser. Rejection and re-connect cases tested. Supported wallet list recorded in docs. | M | Decision: which two wallets. WalletConnect for Substrate signing is a separate spike. | Yes |
| A5. Add funds in place | FC-05 | From Simple, "Add funds" opens a sheet over the trade (amount prefilled with the shortfall, coin fixed, fee and remainder line, Confirm in wallet). Progress and result in the sheet; on success the Buy review opens with the original amount. The three-choice page remains for the nav entry. Deposit recovery panels collapse to one status line with "Details". Two times shown separately: network received, ready to trade. | L | Trading-credit evidence definition (FC-05) from the venue for the second time; first can ship without it, labelled as the node's report. | Yes |
| A6. Send to wallet | FC-06 | One screen at `/wallet/send` (old `/wallet/withdraw` redirects): coin, amount with Max, "Goes to: your wallet <name> (address)", one Confirm in wallet. Request saved before send (pattern from increment 32). Tracker survives reload. When ready to collect and auto-claim has not happened, one button "Collect" with the fee stated before pressing; if the wallet lacks the fee coin, say so with the amount. States from UX 3.3 table each have copy. Bridge-out is a separate, clearly named entry. | L | **V8** (request-to-ID mapping) for lost-reply resolution; verifier auto-claim behaviour (A1 answer) needs operator qualification. UI unification, saved request and tracker from the withdrawals stream can ship first. | Partly |
| A7. Funds page | FC-08 | One row per coin: total, "ready to trade", "in waiting trades" as sub-line, wallet amount on a second line with "Add". No "funding" or "trading account" words (P1 test as an automated check on rendered text). Totals partial-aware. USD estimates with source and age, or "not known". | M (+S for USD) | USD needs datafeed host (**Q4**). Rest none. | Yes, USD later |
| A8. Home | FC-11 | `/` shows prices, a Buy card, and when connected holdings and in-flight items. | M | none | Yes |
| A9. Help and demo | FC-14 | In-app Help for each leg of the journey from the copy deck. Demo mode: mock venue with isolated funds and realistic refusals, visibly labelled, usable for the UX 8 test. | L | none | Yes |

### Epic B: history from the chain (O1)

| Story | FC | Acceptance criteria | Size | Depends on | Now? |
|---|---|---|---|---|---|
| B1. Indexer client and cache | FC-09 | `src/lib/indexer`: typed GraphQL client for INDEXER.md section 3 queries; cursor paging; `_metadata` health; accounts sent as hex public keys; IndexedDB store keyed by genesis hash and account with per-list cursor; cache age exposed; clearing loses nothing. `INDEXER_URL` declared in `envKeys.ts`, `.env.example`, `.env.ipfs.example`; empty means "no indexer" and is a tested state. Import-free logic tested without a DOM; IndexedDB via a fake. Contract test against a recorded fixture. | L | none for the code. Live check needs **Q3**. | Yes |
| B2. Transfers from the chain | FC-09, FC-05, FC-06 | Deposits and claimed withdrawals read from the indexer, merged with the gateway's in-flight items, deduped, each row with date, amount, status and a link to the network record. | M | **Q3** plus venue handlers in `orderbook-addons/subquery-indexer` for the post-reset testnet. Buildable now against the fixture. | Code yes, done no |
| B3. History screen v2 | FC-09 | Two tabs in plain words (Trades, Transfers) plus "Waiting". Every row dated. A coverage line always visible ("Showing your latest N from the trading node. Older history needs the indexer." or "Up to date as of 2 minutes ago"). "History is catching up" from health. CSV exports the requested range from the cache, with dates, fees and totals. Failed read is never "none". | M | B1 | Yes |
| B4. Trades and past orders from signed files | FC-09 | Indexer rows for `VenueTrade` and `VenueOrder` merged with gateway recent trades by `seq:makerOrder:takerOrder`, sorted by trade time. App shows for each row whether it is from the node or from a snapshot the validators signed. Revoked snapshots' rows marked. INDEXER.md updated with the file name, format and `outcomes_root`. | L | **Venue PR #33 merged** (file format, `outcomes_root`, 198-byte summary), indexer handlers verifying the root, **Q3**. | No |
| B5. Charts and daily figures from covered data | FC-10 | 1D/1W/1M ranges and candles only where coverage is complete; gaps visible; 24h change only with 24h of data. | M | B4; or datafeed (**Q4**) for reference candles in Advanced. | No |

### Epic C: Advanced for seasoned traders (O3)

| Story | FC | Acceptance criteria | Size | Depends on | Now? |
|---|---|---|---|---|---|
| C1. Form essentials | FC-12 | Available balance, maker/taker rates, fee estimate, 25/50/75/100 chips and slider, exact quantities, working market switcher with search and favourites. | M | none | Yes |
| C2. Order controls | FC-12 | Time in force (GTC, IOC, FOK as the venue supports), maker only, expiry; each refusal mapped through `failureOf`; "Place orders without review" setting, off by default, with a review sheet when on. Market orders show an estimate from the book or are sent as guarded IOC like Simple. | M | Confirm supported TIF set with venue (already in service per ROADMAP). | Yes |
| C3. Speed | FC-12 | Keyboard: B, S, Esc, Enter, arrows in the book. Book grouping from tick. Side-by-side forms at 1440+. Bottom tabs: waiting, order history, trade history, funds. Cancel all across markets with a count. | L | B3 for history tabs | Yes |
| C4. Stop-limit, OCO | FC-12 | As venue supports. | M | **V4** | No |

### Epic D: safety and decentralisation

| Story | FC | Acceptance criteria | Size | Depends on | Now? |
|---|---|---|---|---|---|
| D1. Key handling decision and fix | FC-03 | S1, S2, S3, S6 resolved: threat model written in ARCHITECTURE.md; seed phrase no longer displayed; UnlockModal copy true; imported keys show on-chain scope before being stored. | M | CEO/Ajeesh decision on passphrase versus limits-only model | Yes |
| D2. Headers and third parties | FC-15 | CSP (script-src self, connect-src from settings, frame-ancestors none), nosniff, Referrer-Policy in nginx example and as meta in the IPFS build; fonts self-hosted; `verify:ipfs` asserts the meta tag. | S | none | Yes |
| D3. Remove Google Drive and legacy code | FC-03, FC-15 | S5 and section 1.3 removed: four Google hooks, provider wiring, env keys, unreachable files, unused dependencies, `i18n.ts` (or wired to the copy deck), 25 `console.log`s, `.npmrc` comment. Bundle size recorded before and after. | M | none | Yes |
| D4. Exit screen | FC-16 | Reachable with the gateway down; builds exit arguments from the archive checked against the chain; explains proof, eligibility (`exitGate`) and disputed-claim holds in plain words; drilled on a halted testnet. | L | **Venue PR #33** (`exitGate`, disputed-claim holds), a halted testnet from the venue team | No (design and copy now) |
| D5. Independent hosting qualification | FC-15 | Same CID on two independently run isolated origins; journey run on both; results recorded. | M | **Ajeesh infra** (two hosts, DNSLink), post-reset endpoints | No |
| D6. CI runs every guard | all | `yarn guards` in CI; add the inline-copy guard from A2 and a chain/token literal guard. | S | none | Yes |

### Epic E: later (not sprinted below)

FC-13 Convert (routed, planned, Phase C), FC-17 price alerts, FC-07 bridge handoff and outbound extrinsic confirmation (needs venue/Hyperbridge confirmation of `hyperFungibleToken.send`), accessibility audit, usability test (UX 8), performance budget, closed beta.

### Rebase item (do first when PR #33 merges)

R1. Adopt PR #33 (S to M, **venue**): new testnet genesis in `.env.example` and fixtures, 198-byte summary decoding wherever the app reads `Snapshots`, re-run all tests, update INDEXER.md and ARCHITECTURE.md 3.2 with real field names. Every sprint branch after that rebases on it. Until then, avoid touching `src/venue` imports so the rebase is mechanical.

---

## 5. Sprints

One branch each, mergeable alone, one engineer, 1 to 3 days. Order puts a usable beginner journey first and keeps O1 moving in parallel from sprint 3.

| # | Branch | Stories | FC | Days | External dependency | Journey leg it fixes |
|---|---|---|---|---|---|---|
| 1 | `fix/journey-defects` | A1, D6 | FC-01, 11, 14 | 2 | none | All: dead links, dead controls, fake zeros |
| 2 | `feat/one-vocabulary-funds` | A2 part 1: Wallet, Deposit, Transfer, Header, nav, `_shared`, terms; inline-copy guard in warn mode | FC-08, 14 | 3 | none | B, F wording |
| 3 | `feat/indexer-client` | B1 | FC-09 | 3 | none (fixture). Live check: **Q3** | E foundation |
| 4 | `feat/setup-one-screen` | A3, D1 | FC-03, 04 | 3 | Venue one-line answer on multi-market scope. Sponsored path: deployed sponsor | A |
| 5 | `feat/get-a-wallet` | A4 | FC-04 | 2 | Wallet choice | A (no wallet) |
| 6 | `feat/add-funds-in-place` | A5 | FC-05 | 3 | none for v1 | B, and B to C handoff |
| 7 | `feat/history-v2` | B3, A2 part 2 (History, ConnectWallet remnants, notifications); guard to fail mode | FC-09, 14 | 3 | none (gateway window, labelled) | E |
| 8 | `feat/send-to-wallet` | A6 without lost-reply ID recovery | FC-06 | 3 | none for the unified flow. **Cannot close FC-06 without V8** and operator auto-claim evidence | F |
| 9 | `feat/funds-one-balance` | A7 without USD | FC-08 | 2 | none | "What do I own" |
| **Milestone M1** | | Journey A to F usable at about 14 actions; candidate for the first internal walkthrough on the post-reset testnet | | about 24 days | | |
| 10 | `chore/adopt-venue-pr33` | R1 | FC-09, 16 | 1 to 2 | **Venue PR #33 merged.** Slot it wherever it lands; it pre-empts the queue | - |
| 11 | `feat/indexer-transfers` | B2 | FC-09 | 2 | **Q3**, venue handlers on the testnet indexer | E (transfers with dates from chain) |
| 12 | `feat/demo-mode` | A9 demo half | FC-14 | 3 | none | Enables UX 8 testing without the venue |
| 13 | `chore/remove-legacy` | D3, D2 | FC-03, 15 | 2 | none | - |
| 14 | `feat/advanced-form` | C1 | FC-12 | 2 | none | O3 |
| 15 | `feat/advanced-controls` | C2 | FC-12 | 3 | none | O3 |
| 16 | `feat/indexer-trades` | B4 | FC-09 | 3 | **PR #33, Q3, indexer verifying `outcomes_root`** | E (full history, O1 complete) |
| 17 | `feat/home-markets` | A8, markets sort and gainers | FC-11 | 3 | Sparklines and 24h need B4 or Q4 | Discover |
| 18 | `feat/advanced-speed` | C3 | FC-12 | 3 | none | O3 |
| 19 | `feat/exit-screen` | D4 | FC-16 | 3 | **PR #33 `exitGate`, halted testnet drill** | P7 |
| 20 | `feat/help-usd-charts` | A9 help half, A7 USD, B5 | FC-14, 08, 10 | 3 | **Q4** for USD; B4 for ranges | - |
| then | qualification | D5, live-wallet evidence per FC row, a11y, UX 8 test | FC-15, section 4 | 4 to 6 sprints | Ajeesh infra, testers | - |

Sprints that cannot complete without someone else: 10 (venue), 11 (Q3 + handlers), 16 (venue + Q3), 19 (venue), 20 in part (Q4), and the tail of 4 and 8 (sponsor, V8). Sprints 1, 2, 3, 5, 6, 7, 9, 12, 13, 14, 15, 18 and most of 4 and 8 can start today.

Critical path for O1: sprint 3 (now) -> Q3 answered and testnet indexer up with venue handlers -> sprint 11 -> PR #33 merged and indexer verifying `outcomes_root` -> sprint 16. The two asks to make this week: Ajeesh, a testnet indexer host and URL on the post-reset chain (Q3); venue team, the fills/outcomes file name, encoding and root computation as a fixture file plus expected root, so sprint 3's fixture and the indexer handler share one test vector.

Asks to raise with the venue team (no edits proposed in `src/venue`):

1. May a device scope list several markets or all USDT markets, and what is the limit (C1)?
2. V8, formally sent (ROADMAP says "proposed, not sent").
3. A test vector for the outcomes file and `outcomes_root`.
4. Post-reset genesis hash, pallet name and the block the pallet starts at.
5. `exitGate` semantics and the user-visible states of a disputed-claim hold, in one table, for D4's copy.
6. Whether `src/venue/chain.ts`, `claims.ts`, `exit.ts` will be wired through the service layer by them or by the front end.
7. Confirm the outbound bridge extrinsic (`hyperFungibleToken.send`) before any mainnet use.

---

## 6. What Vivek needs to know to be productive

**Run it**

- Node 22 (`.nvmrc`), yarn classic. `.npmrc` sets `legacy-peer-deps`.
- `yarn dev` needs a `.env`; copy `.env.example`. `VENUE_GATEWAY_URL=/` with `VENUE_GATEWAY_UPSTREAM` proxied by Vite in dev.
- Before every PR: `node node_modules/typescript/bin/tsc --noEmit`; `set -a && . ./.env.example && set +a && npx vitest run` (the tests read `VENUE_*` at import time; without the env they fail confusingly); `yarn guards` (CI runs only four of the nine, so run all locally); `yarn build:ipfs && yarn verify:ipfs` if routing or `index.html` changed.
- The suite takes about 3.5 minutes; the `@polkadot/* has multiple versions` warnings are noise.

**Layout and aliases**

- `@/` is `src/`. `@orderbook/core` is `src/core` (vendored from the old OFE monorepo, hence its odd provider tree and names like `onToogleConnectExtension`, a typo that is load-bearing in about 10 files).
- `src/venue/` is yours. The app's adapter is `src/core/utils/orderbookService/venue/` (`service.ts` is the hub; `mapping.ts` turns wire types into app types; `units.ts` does exact decimal text). 20 other files import `@/venue/*` directly today (mostly `codec`, `errors`, `signer`); if you move or rename an export there, grep `from "@/venue/` first.
- Pure logic lives in `src/lib/**` and is import-free by convention so it tests without React. Put maths and decisions there, not in components.
- Simple view: `src/features/simpleTrade/`. Pro view: inside `src/pages/Trade.tsx`.

**Rules that will fail your PR or mislead a user**

1. Words go in `src/copy/<area>.ts`, then add the deck to the import list in `src/copy/copy.test.ts` (it is not globbed). Simple strings: 15 words, short words, no word from `JARGON` or `PROMISES` in `src/copy/check.ts`.
2. No em or en dashes anywhere, including comments and docs (`scripts/check-dashes.sh`).
3. The product name appears only in `src/config/brand.ts`. Use `BRAND.name`, `CHAIN.name`. Do not copy the existing places that type "Polkadex" or "PDEX"; they are defects.
4. No `process.env` in `src/core`; no endpoint literals outside `src/config` (guards). New env keys must be declared in `src/config/envKeys.ts` or they are not injected.
5. Never render an unknown as a value. Do not use `num()`, `usd()` or `pct()` from `src/lib/format.ts` for anything that can be missing (they return "0"). Use `amountText` from `src/lib/trade/display.ts` with exact decimal strings, and `tickerNumber` / `UNKNOWN_FIGURE` for display. Lists go through `ListState` (failure is checked before emptiness).
6. Amounts are decimal strings or bigint end to end. A JS number for money is a bug; `Number()` is acceptable only for a zero test.
7. An uncertain write is never retried automatically and never reported as failed. Follow the journal pattern (`src/venue/orderJournal.ts`, increment 32's saved stop requests): save before send, lock across tabs, resolve from evidence.
8. EVM libraries (wagmi, viem, web3modal) may be imported only under the Bridge route (`check-bundle-scope.sh`).
9. Every screen with its own data needs an `ErrorBoundary`; one uncaught render error blanks the app otherwise (ENGINEERING-RULES 10).
10. Tests assert against the copy deck's exports, not retyped strings (rule 14), and a negative assertion needs a positive twin (rule 12).

**Process**

- CLAUDE.md tells every AI session to diff `docs/UX-LEARNINGS-FROM-TESTNET.md` against `~/Projects/Mitrio/UX-LEARNINGS-FROM-TESTNET.md` before each task. That path exists only on Ajeesh's machine. Your assistant will not find it; treat the in-repo copy (2,302 lines) as what you have and ask Ajeesh for the current file. Sections 5 (dead ends), 6 (two accounts) and 7 (wallets) are the ones that bite.
- FEATURE-COMPLETION.md IDs (FC-01 to FC-17) are stable; name the IDs a PR advances. No row is "Implemented" without live evidence.
- `UX-IMPLEMENTATION-NN.md` files are a diary, one per increment. Useful for "why", not a spec. UX.md and PRODUCT.md are the spec; where the code disagrees (nav names, Funds page, Send to wallet), the code is behind, not the doc.
- `docs/archive/` is history. `FORK.md`, `GETTING_STARTED.md` and parts of `README.md` at the root predate the docs set; check them against `docs/README.md` before trusting them.

**Traps**

- `src/core/constants/notifications.ts` and `src/core/providers/**` still carry OFE copy and routes. Do not extend them; replace.
- `connectWalletProvider/index.tsx` (611 lines) mixes wallet selection, key storage, Google Drive and backup. Changes there affect connect, setup, unlock and backup at once; `ConnectWallet.test.tsx` and `TradingAccounts.test.tsx` are the safety net.
- Device keys are stored with an empty password today (section 3.2 S1). Do not build anything that assumes they are protected.
- `Trade.tsx` resets drafts by remounting on a `version` key when market, wallet or key changes (lines 53-66). Adding state above `TradeWorkspace` bypasses that reset.
- `dist/` is git-ignored but may be present and stale; never read sizes from it without rebuilding.
- The local `.env` on this machine is read-only and contains real values (a gateway secret, a Sentry DSN). It is ignored by git; keep it that way and never paste it into an AI prompt.

---

## 7. Limits of this review

- No browser, wallet or testnet was used. Every "works" above means "has a real code path and passing tests", not "seen working".
- PR #33 was not readable from this session; section 2.1 and the sprint dependencies rely on the brief's description of it.
- `src/venue/` was read only where the app touches it. The matching-engine whitepaper and IPFS docs were not audited.
- Action counts in section 2.2 come from reading the components, not from a click-through; a real walkthrough may differ by one or two either way.
- Inline-copy counts are from pattern matching and under-count multi-line JSX text.
