# Wiring the Mitra Markets UI to the existing backend (`@orderbook/core`)

**Principle:** don't fork any business logic. Every Mitra Markets screen is a *view* over
the same hooks/providers the production app already uses. The mockups
(`Mitra Markets App.dc.html`, `Mitra Markets Trade.dc.html`) are plain HTML for design review;
when you rebuild them as React in `polkadex-nova`, each piece of sample data maps
to a real hook below. (`polkadex-nova` already consumes `@orderbook/core` as
source via Vite aliases — see its README — so these imports work today.)

## The one rule that fixes "ease of use": one account, one balance
The community pain is the **funding-account vs. trading-account** split. Keep it
**out of the UI**. The wiring pattern:
- On connect, auto-create the trading (proxy) key — `useConnectWalletProvider().onImportFromMnemonic(...)` with a generated mnemonic (already done in `features/connect/ConnectWallet.tsx`).
- Show **one** balance number = the *tradable* balance from `useFunds()`.
- "Add money" routes funds to where they're tradable and auto-transfers funding→trading behind the scenes, so the user never sees the hop.

---

## Screen → hook map

### Connect / onboarding modal
- Extensions list: `useExtensions()` (`@polkadex/react-providers`) → `extensionsStatus`.
- Accounts: `useExtensionAccounts()` → `extensionAccounts`.
- Flow: `useConnectWalletProvider()` → `onSelectExtension`, `onSelectWallet`, `onImportFromMnemonic({ mnemonic, name, password:"" })`, `localTradingAccounts`, `onSelectTradingAccount`, `onLogout`.
- Open/close modal: `useSettingsProvider().onToogleConnectExtension(bool)`.
- The mock's "pick wallet → setting up → all set" = exactly this sequence; the spinner step is the `onImportFromMnemonic` await.

### Header — address pill / account menu
- `useProfile()` → `selectedAddresses.mainAddress` (show truncated). `onLogout` from `useConnectWalletProvider`.

### Home — balance + holdings
- Total + per-asset rows: `useFunds()` → `balances` (each `{ asset, free, … }`). Sum `free × price` for the headline number.
- Prices / 24h change for each holding: cross-reference `useMarkets()` / `useTickers()`.
- The three big buttons just navigate (`react-router`) to Add money / Trade / Get PDEX.

### Markets
- `useMarkets()` → `list` (name, last, `price_change_percent_num`, volume). Filter with the search box client-side. Row "Trade" → `/trading/:id`.

### Trade (simple **and** pro)
- Market: `useMarkets()` + `getCurrentMarket(list, id)`.
- Order book / trades / open orders: `useOrderbook(marketId)`, `useRecentTrades(marketId)`, `useOpenOrders(marketId)`.
- Place order: `useCreateOrder().mutateAsync({ symbol:[base.id, quote.id], side:"Bid"|"Ask", price, orderType:"LIMIT"|"MARKET", amount, market })`.
- **Simple mode** = the same `useCreateOrder` call, but the UI collects only "amount to spend" and derives price from the book (market order) — no order-book/precision controls. **Pro mode** = the full terminal (`Mitra Markets Trade.dc.html`). One data layer, two views.
- ⚠️ Loading flag: `useCreateOrder` exposes `isLoading`; `useDeposit/useWithdraw` expose `loading` (`status === "loading"`). Read the right one per hook — they differ.

### Add money (Deposit / Withdraw / receive address)
- Assets + tradable balance: `useFunds()`.
- "From my wallet": `useDeposit().mutateAsync({ asset, amount, account })`.
  - ⚠️ **Bug to fix when you wire this:** the hook expects `asset` to be the **asset object** (`Record<string,string|null>`), not `asset.id`. The current `pages/Deposit.tsx` passes `asset.id` — pass the whole `asset` (and `account = selectedWallet` from `useConnectWalletProvider`).
- Withdraw mirror: `useWithdraw().mutateAsync({ asset, amount })`.
- "From elsewhere" (address + QR): `useProfile().selectedAddresses.mainAddress`. Replace the mock's faux QR with a real encoder (e.g. `qrcode.react`) over that address.

### Get PDEX (Buy / Swap)
- No core hook yet — this is the one genuinely new integration. Wire the amount/quote to the **Hyperbridge** routing+quote API, then settle into the tradable balance. The mock's quote math is a placeholder.

### Activity
- `useOrderHistory()`, `useTradeHistory()`, `useTransactions()`. Merge + sort by time (`sortOrderDescendingTime` helper exists), group by day. Plain-language titles ("Bought 200 PDEX") are a formatting layer over the raw records.

### Settings drawer
- Theme / up-down: the app's `lib/theme.ts` (`useTheme`, `useUpDown`) already writes `data-theme` / `data-updown` — keep it.
- ⚠️ Language `<Select>` in `SettingsPanel.tsx` is currently dead (`defaultValue`, no `onChange`). Wire it to `i18n.changeLanguage(...)` (`src/i18n.ts` exists) or hide it until it works — the redesign doc explicitly calls out dead settings UI.

---

## Practical order of work
1. Header + nav + account menu (`useProfile`, `useConnectWalletProvider`).
2. Home over `useFunds` + `useMarkets`.
3. Markets (`useMarkets`).
4. Add money — and **fix the `asset` arg bug** while you're in there.
5. Trade simple mode (`useCreateOrder` market orders); keep the pro terminal.
6. Activity (history hooks).
7. Get PDEX (Hyperbridge) — last, since it's new integration work.
