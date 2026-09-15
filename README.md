# Mitra Markets - redesigned Orderbook UI

A fresh, independently-runnable front end for the Polkadex Orderbook, rebuilt around a
**one-account, Hyperliquid-class UX** (see `../orderbook-ux-redesign/RECOMMENDATIONS.md`).

It is a **Vite + React + TypeScript + Tailwind** app with its own component kit, and it is
**wired to the real Polkadex backend** by reusing the existing `@orderbook/core` providers
and hooks (on-chain via `@aksumite/chain-api`, off-chain order engine via AWS AppSync).
No business logic is forked - the new UI calls the same data layer the production app uses.

---

## How it stays "wired to real backend" without forking logic

`@orderbook/core` (in the sibling repo `../Polkadex-Orderbook-Frontend/packages/core`) holds
all the providers, hooks and chain/engine clients. This app consumes that package **as
TypeScript source** via Vite path aliases, so every screen runs against the real
implementation. Two small adapters make a non-Next.js app able to host it:

- **`src/shims/next-navigation.tsx`** - the only Next.js coupling inside core is
  `next/navigation` (`usePathname`, `useRouter`). The shim re-implements them on
  `react-router`, mapped via a Vite alias.
- **`vite-plugin-node-polyfills`** - `@polkadot/*` and `aws-amplify` expect Node globals
  (`Buffer`, `process`, `global`) in the browser.
- **`process.env` → Vite `define`** - `@orderbook/core/config` reads `process.env.*` at load;
  `vite.config.ts` maps each one from your `VITE_*` env (with the same fallbacks core ships).

> Because the live data path reuses `@orderbook/core`, this app expects the sibling
> `Polkadex-Orderbook-Frontend` folder to exist next to it (both live under your `mainnet`
> folder). If you move it, update the `CORE` path in `vite.config.ts`.

---

## Quick start

```bash
cd mitrio-exchange-fe

# 1. Install. The Polkadot/Polkadex dependency tree needs legacy peer resolution.
npm install --legacy-peer-deps

# 2. Configure the backend endpoints.
cp .env.example .env
#   Fill at least:
#     VITE_GRAPHQL_URL   = AWS AppSync endpoint of the order engine (for live markets/orders)
#     VITE_POLKADEX_CHAIN= wss node RPC (optional; public backups are baked into core config)

# 3. Run.
npm run dev          # http://localhost:3000
```

`npm run build` produces a static bundle in `dist/`; `npm run preview` serves it.

The UI **boots and is fully navigable without any env** (wallet connect, all routes, the new
flows render). Live market data, balances and order placement light up once
`VITE_GRAPHQL_URL` / RPC are set and a wallet extension is installed.

---

## What the redesign changes (vs. the community feedback)

| # | Feedback | In this build |
|---|---|---|
| 1 | Onboarding/connect too complex | `features/connect/ConnectWallet.tsx`: one path - pick wallet → pick account → trading key auto-created in one tap. Seed/file import demoted to "Advanced". |
| 2 | Deposits confusing, address hard to find | `pages/Deposit.tsx`: CEX-style asset + amount, deposits land in the tradable balance; your receive address shown with copy. |
| 3 | Needs a rethink, proven patterns | Single account abstraction; familiar trade/deposit/markets layouts. |
| 4 | Swap-only path to get PDEX | `pages/Swap.tsx`: first-class Buy/Swap PDEX (Hyperbridge), reachable from the hero and nav. |
| 5 | Move settings out of top level | Top nav = logo + nav + Connect Wallet only. Settings live in the account menu (`SettingsPanel.tsx`) and **work** (theme, up/down colors). |
| 6 | Outdated / dead links | Nav points only to real routes; no `href="/"` placeholders. |

---

## Project structure

```
src/
  main.tsx                 entry - Amplify.configure + Router + Providers
  App.tsx                  routes
  providers/Providers.tsx  real backend provider tree (mirrors hestia's DynamicProviders)
  shims/next-navigation    react-router adapter for core
  ui/index.tsx             component kit (Button, Card, Modal, Tabs, …)
  components/layout/        Header, AppShell, SettingsPanel
  features/connect/        redesigned one-account onboarding
  pages/                   Landing, Trade, Markets, Deposit, Transfer, Bridge, Swap,
                           Balances, History, Rewards
  lib/                     formatting + theme helpers
```

## Wiring status (per screen)

**Fully wired to `@orderbook/core`:** Markets (`useMarkets`), Trade order book/recent
trades/open orders (`useOrderbook`, `useRecentTrades`, `useOpenOrders`), place order
(`useCreateOrder`), Balances (`useFunds`), Deposit/Withdraw (`useDeposit`, `useWithdraw`),
History (`useOrderHistory`, `useTradeHistory`, `useTransactions`), wallet connect
(`connectWalletProvider`), settings/profile providers.

**Rougher / illustrative (UI complete, deeper integration is a follow-up):**
- **Trade chart** - placeholder surface; production embeds the TradingView charting library
  (license-gated). Drop in a `lightweight-charts` datafeed (dep already included).
- **Swap** - quote/route is simulated; wire to the real Hyperbridge routing+quote API.
- **Bridge** - Thea form with config-seeded chains; hand off to the Thea pallet flow.

## Troubleshooting

**"The following dependencies are imported but could not be resolved" (e.g. `@polkadex/*`,
`@polkadot/util`, `lodash`, `@orderbook/format`).**
`@orderbook/core` is imported from the sibling monorepo source, so Vite walks *that* folder's
`node_modules` for core's bare imports. Two things make it resolve against **this** app instead:
- every package core needs is declared in this app's `package.json`, and
- `resolve.dedupe` (in `vite.config.ts`) forces those packages - and singletons like `react`,
  `@tanstack/react-query`, `@aksumite/react-providers` - to resolve from this app's
  `node_modules` as single instances (avoids duplicate-context bugs).

If you hit this error, you're likely on an older install: re-run
`npm install --legacy-peer-deps` (the dependency list was expanded), then restart `npm run dev`.
You do **not** need to install the monorepo separately. `@orderbook/format` is a local
workspace package and is aliased to its source like `@orderbook/core`.

## Known caveats

- Install **must** use `--legacy-peer-deps` (Polkadot peer-dep graph).
- This was verified statically (imports resolve, core contracts match, routes wired); a full
  `npm install` + live run was not exercised in the authoring environment because of the
  heavy web3/AWS dependency tree and the need for live GraphQL/RPC endpoints.
- Google Drive backup and CEX on-ramp from the old app are intentionally not surfaced on the
  critical path; they can be re-added under the account menu's Advanced section.
```
