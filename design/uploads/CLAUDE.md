# Polkadex Orderbook Frontend — DEX Trading UI (Turborepo Monorepo)

Decentralized exchange UI for Polkadex. Turborepo monorepo, Yarn workspaces, yarn@1.22.19.

## Monorepo Structure

```
orderbook-frontend/
├── apps/hestia/           # Next.js 14 App Router — the main DEX UI (only app)
├── packages/core/         # Shared business logic: providers, GraphQL, hooks, utils, types
│                          # Transpiled directly from source via transpilePackages (no build step)
├── packages/format/       # Number/balance formatting utilities
├── packages/eslint-config/# Shared ESLint config
├── packages/tsconfig/     # Shared TypeScript configurations
└── __test__/              # Integration tests (Jest + ts-jest)
```

## Commands

```bash
# From repo root (via Turbo):
yarn dev          # Start hestia dev server
yarn build        # Build all packages
yarn lint         # Lint all packages
yarn format       # Prettier format all TS/TSX/MD

# Scoped to hestia:
yarn workspace @orderbook/hestia dev
yarn workspace @orderbook/hestia build
yarn workspace @orderbook/hestia lint --fix

# Tests:
cd __test__ && npx jest                              # All tests
cd __test__ && npx jest helpers/convertExponential   # Single test
cd packages/core && npx jest                          # Core package tests
```

## Stack

- Framework: Next.js 14, App Router
- Language: TypeScript (strict)
- Package manager: yarn@1.22.19 (Yarn Classic)
- Monorepo: Turborepo
- Styling: Tailwind CSS + @polkadex/ux component library
- GraphQL: @apollo/client (Rust backend) + AWS AppSync (legacy, toggled by USE_NEW_BACKEND)
- State: @tanstack/react-query
- Charts: lightweight-charts (pinned 4.1.3)
- Wallet: @polkadex/react-providers (Polkadot.js extensions)
- Auth: AWS Cognito (aws-amplify)
- Bridge: @polkadex/thea (cross-chain bridge SDK)

## Architecture

### Provider Stack (DynamicProviders)

All providers loaded client-side only via Next.js `dynamic()` (no SSR). Nesting order matters — inner providers depend on outer ones:

```
QueryClientProvider (TanStack Query)
  └── SettingProvider (toast, global settings)
       └── ExtensionsProvider / ExtensionAccountsProvider (Polkadot wallet)
            └── UserAccountsProvider
                 └── ProfileProvider (AWS Cognito)
                      └── NativeApiProvider (Polkadot.js API connection)
                           └── OrderbookServiceProvider (core DEX service)
                                └── SessionProvider (trading session / trade accounts)
                                     └── SubscriptionProvider (real-time data)
                                          └── TransactionManagerProvider
                                               └── ConnectWalletProvider
```

**CRITICAL: Never reorder providers. Inner providers depend on outer ones. Moving a provider breaks the dependency chain.**

### Backend Strategy Pattern (GraphQL Migration)

`packages/core/src/utils/orderbookService/appsync/` uses a strategy pattern toggled by `USE_NEW_BACKEND`:

| File | Backend | Purpose |
|------|---------|---------|
| `readStrategy.ts` | AppSync (legacy) | Queries |
| `writeStrategy.ts` | AppSync (legacy) | Mutations |
| `subscriptionStrategy.ts` | AppSync MQTT (legacy) | Real-time subscriptions |
| `newSubscriptionStrategy.ts` | GraphQL WS (Rust backend) | Real-time subscriptions |

Compatibility wrapper: `packages/core/src/helpers/graphqlCompat.ts` — use `sendQuery()` for new code, it auto-selects backend.

Apollo Client setup: `packages/core/src/helpers/graphql.ts`
Config: `packages/core/src/config/graphql.ts`

### App Routes (apps/hestia/src/app/)

Each route page dynamically imports a Template component (`ssr: false`):

- `/trading/[id]` — Main trading view (orderbook, chart, order placement)
- `/thea` — Cross-chain bridge (Thea protocol)
- `/transfer` — Token transfers
- `/balances` — Portfolio/balances
- `/history` — Trade/order history
- `/rewards` — LMP rewards (gated by `ENABLE_LMP`)

Route access: `apps/hestia/src/middleware.ts` (redirects based on feature flags: maintenanceMode, isBridgeEnabled, enableLmp).

## Environment Variables

Key variables (copy `.env.migration.example` as starting point):

- `USE_NEW_BACKEND` — `true` = Rust GraphQL; `false` = AWS AppSync
- `GRAPHQL_URL` / `GRAPHQL_WS_URL` — GraphQL HTTP and WebSocket endpoints
- `POLKADEX_CHAIN` — Polkadot WebSocket RPC endpoint
- `READ_ONLY_TOKEN` — Auth token for read-only queries
- `LANDING_PAGE` — Default market (e.g. `PDEXPWETH`)
- `DISABLED_FEATURES` — Comma-separated disabled feature flags

## Critical Rules

- ALL price/amount display: format from smallest unit to human-readable at the VIEW layer only. Internal state stays in raw integers/Decimal.
- NEVER do arithmetic on displayed (formatted) values — compute on raw values, then format for display.
- Use BigInt or a decimal library for all token amount calculations. NEVER use JS `number` for token amounts (loses precision above 2^53).
- Provider nesting order in DynamicProviders MUST NOT be changed without understanding the full dependency chain.
- `lightweight-charts` is pinned at 4.1.3 — do not upgrade without testing chart rendering.
- When adding new GraphQL operations, use `sendQuery()` from `graphqlCompat.ts` — never call Apollo or AppSync directly.
- New routes: use App Router patterns. Dynamic import with `ssr: false` for template components.
- Never mix App Router and Pages Router patterns in the same file.

## Deployment

- Docker: `Dockerfile` builds standalone Next.js output; `docker-compose.yml` expects env vars from `.env`
- PM2: `ecosystem.config.js` + `deploy-with-pm2.sh` for direct server deployment
- CI: GitHub Actions (`.github/workflows/ci.yml`) runs lint on every push

## Cross-Repo Dependencies

- Consumes GraphQL API from the Orderbook backend repo (server/)
- WebSocket subscriptions connect to Orderbook backend (Rust GraphQL WS)
- Submits on-chain transactions to Polkadex Chain (via wallet extension)
- GraphQL schema changes in the backend repo require coordinated update here
- Type definitions for Order, Trade, TradingPair must match backend definitions
