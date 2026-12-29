# Polkadex Orderbook front end

See the [project testing rules](docs/HANDOVER.md#7-testing-and-review-match-risk) and [targeted browser checks](e2e/README.md) before contributing.

The Polkadex Orderbook, rebuilt as a Vite + React + TypeScript + Tailwind app on the
venue's API, in the original Polkadex colours.

**The venue is the only backend.** The old orderbook backend (the Rust GraphQL server,
AWS AppSync, the SubQuery indexer) is being decommissioned, and nothing here calls it.
Markets, the book, trades, balances, orders, sessions and withdrawals come from the
venue gateway; deposits, claims and the trading key's setup are calls on the settlement
chain. All of it goes through one layer:

- **`src/venue/`** - the venue API layer (REST, streams, SCALE codec, signing, nonces,
  sessions, claims, forced exit, sponsored registration). Owned by the venue team; see
  `src/venue/README.md`. Changes to it come as PRs from that team.
- **`src/core/utils/orderbookService/venue/`** - the service the hooks and providers call;
  it is the only caller of `src/venue/` and turns its wire types into the app's.
- **Screens, theme and copy** (`src/pages`, `src/features`, `src/components`, `src/ui`,
  `src/index.css`) are the front end's.

The brand lives in one place, `src/config/brand.ts`, and the colours in the tokens at the
top of `src/index.css` (taken from Orderbook-Frontend's `themeConfig.ts`). `yarn guards`
fails the build if a brand literal or a stale logo appears anywhere else.

**Where this came from.** The repo carries the full history of `mitrio-exchange-fe`: the
Mitrio build, the venue team's reference build (`venue/data-layer`, which replaced the old
`@orderbook/core` data layer with the venue service), and their newest API layer
(`venue/api-v0.6.14`). The plan of record is in `docs/` (start at `docs/README.md`);
the Mitrio-era documents are in `docs/archive/mitrio/`.

### Build for one network

Existing deployments default to `NETWORK=testnet`. Use a dedicated `.env.mainnet`
with `yarn build:mainnet` for the web host, or supply the same settings with
`NETWORK=mainnet yarn build:ipfs` for static hosting. Use `yarn test:profiles` to
exercise the release configuration against offline fixtures.

Set the deployment's `VENUE_GENESIS_HASH`, `VENUE_ID`, `VENUE_PALLET`,
`VENUE_RPC_URL`, `VENUE_GATEWAY_URL` and optional `VENUE_GATEWAY_WS_URL`.
Set `INDEXER_URL` to the history service for that chain. Leaving it empty
selects the recent gateway history. The mainnet profile pins the Polkadex
genesis, PDEX, 12 decimals and SS58 prefix 88. The testnet profile accepts
`CHAIN_NAME`, `CHAIN_SS58` and the venue's native token settings. Mainnet builds
reject enabled faucet or development-account settings, a configured faucet,
Sepolia RPCs, the test bridge addresses, and local or insecure service endpoints. A web deployment can use
same-origin proxy paths. IPFS needs absolute service URLs.

On upgrade, reconnect the wallet once. Encrypted keys from the original
private testnet remain accessible at its original venue. Mainnet starts with
its own empty key store. Mainnet bridge transfers await a qualified route.

---

## Quick start

```bash
cd polkadex-orderbook-fe

# 1. Install (yarn v1, Node 20 per .nvmrc).
yarn install --frozen-lockfile

# 2. Configure the venue.
cp .env.example .env
#   The VENUE_* keys without a default are required: the build stops and names any
#   that is missing. The values there are the private testnet's.

# 3. Run.
yarn dev             # http://localhost:3000
```

`yarn build` produces a static bundle in `dist/`; `yarn preview` serves it. `yarn test` and
`yarn guards` must pass before a push.

Markets, balances and orders come from the venue the `VENUE_*` keys name, and signing
needs a wallet extension.

---

## Demo on the private testnet

The app is built and served on the testnet's host, as the user `build`, with the values in
`.env.example`:

```bash
cd ~/mitrio-exchange-fe
cp .env.example .env
yarn install --frozen-lockfile
yarn build
yarn vite preview --host 127.0.0.1 --port 5173 --strictPort
```

`vite preview` serves `dist/` and forwards `/v1`, WebSocket upgrades included, to the
gateway at `VENUE_GATEWAY_UPSTREAM`, because the testnet's gateway answers no other origin
(its `gateway.cors_origins` is empty, venue api.md §1). The page reaches the chain's node
itself, over WebSocket at `VENUE_RPC_URL`.

From a browser on a Mac, one tunnel carries the page and the node (ports 5173 and 9944 must
be free on the Mac):

```bash
ssh -N -L 5173:127.0.0.1:5173 -L 9944:127.0.0.1:9944 build@<testnet host>
```

Then open http://127.0.0.1:5173.

**A funded account.** The testnet funds the public development account `//Tester1`: it
holds the native token (Unit) and VQ, and is registered with one trading key. To use it,
import the public development mnemonic into a wallet extension that takes a derivation
path, as sr25519 (polkadot{.js}: "Import account from pre-existing seed"):

```
bottom drive obey lake curtain smoke basket hold race lonely fit walk
```

with the derivation path `//Tester1` (polkadot{.js}: under Advanced). The account is
`5DPQCwb5mmfyR8Ugf54TFoTwu7SMsXUwRqxQJpT8eYnQcdgF`, shown by the app as
`esn669D4Wxv9MQz4FCE2NmPPVdRjothiGQHHXS6RD24qApS59`. The seed is public: use it on this
testnet only. In the app, connect that account and create a trading account; it is
registered already, so the wallet signs once.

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
