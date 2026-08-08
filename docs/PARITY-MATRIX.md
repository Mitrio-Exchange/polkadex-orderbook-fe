# Mitra Markets vs OFE - Feature Parity Matrix

Compiled 2026-08-06 from a full read of `mitra-markets-fe` (formerly
`mitra-markets-fe`) against `Orderbook-Frontend/apps/hestia` (OFE) as deployed to
testnet.polkadex.ee today. Every status cites the file it was judged from.

**Legend:** DONE = works against today's backend · PARTIAL = UI exists, wiring
incomplete or stale · STALE = wired to a retired backend path · ABSENT = not built.

## The one finding that frames everything else

MM's data layer (`src/core`, `src/format`) is a **vendored snapshot of
`@orderbook/core` taken before the AppSync removal and before this week's
fixes**. Evidence:

| Retired/broken pattern | MM (`src/core`) | OFE (`packages/core`) |
|---|---|---|
| `USE_NEW_BACKEND` flag | present (2 files) | removed |
| AWS Amplify transport | present (5 files, deps `@aws-amplify/*` in package.json) | removed |
| `JSON.parse(result.data.*)` on write replies | present (4 sites) - throws on the Rust backend's hex replies | replaced by `interpretUserActionResponse` (tested) |
| Swallowing catch (`errors && errors.length`) | present - fabricates success on failure | unconditional rethrow via `describeWriteError` (tested) |
| Apollo errors dropped (`errorPolicy: "all"` + no forwarding) | present | `toGqlErrorList` forwarding (tested) |
| `mapApiOrderToOrder` throw emptying open orders | present (5 sites) | guarded by `splitByKnownMarket` (tested) |
| Paginator null-field crash | present | `readGqlPage` (tested) |

**Consequence: no order-related feature in MM works against today's backend,
regardless of how finished its UI looks.** The vendored core must be re-synced
from OFE before parity grading of trading features means anything. This is WBS
Phase 0.

## Feature matrix

### Foundation
| Feature | OFE | MM | Evidence / gap |
|---|---|---|---|
| Framework | Next.js 15 App Router, standalone | Vite + React 18 SPA, react-router | `vite.config.ts`; different by design, keep |
| Deploy | Docker/systemd on VPS (`scripts/`) | Cloudflare Workers (`wrangler deploy`), **no wrangler config file found** | `package.json` scripts; `CLOUDFLARE_DEPLOY.md` |
| Git | repo, branch discipline | **not a git repo** (rename detached it or never init'd) | `git rev-parse` fails |
| Data layer | workspace `@orderbook/core` (current) | vendored stale copy | see table above |
| Env handling | Dockerfile ARGs + turbo declarations + sync-env.sh + credential guard | Vite `define` of ~6 vars | `vite.config.ts:54-70`; no guard, no reference file |
| Error surfacing discipline | failed reads ≠ empty; no fake success; engine messages surfaced | pre-fix on all three | this week's OFE work, absent here |
| Tests | 136 (hestia 58, core 53, format 25) | **none** | no test config in package.json |
| Sentry / observability | wired: DSN, env, releases, source maps | absent | no @sentry dep |
| PWA / offline fallback | yes (`~offline` + fallbacks config) | n/a (SPA; CF Workers) | decide: skip or add |
| i18n | none (strings inline) | i18next wired | MM ahead here |

### Trading
| Feature | OFE | MM | Evidence |
|---|---|---|---|
| Chart | GraphV2 + `@orderbook/chart` + UDF datafeed gateway | `lightweight-charts` direct, `<Chart>` in Trade.tsx | needs datafeed gateway wiring + poll/backoff patterns from GraphV2 |
| Orderbook panel | live, subscriptions | `<OrderbookPanel>` + `useOrderbook` | PARTIAL - hook is stale-core |
| Recent trades | live | `<useRecentTrades>` wired | PARTIAL - same |
| Place order: limit + market | full validation vs market config | `<PlaceOrder>` `<SimpleTrade>` `<ProTerminal>` in Trade.tsx (374 lines) | PARTIAL - **Simple/Pro split already scaffolded**, ahead of OFE conceptually |
| Stop-limit | UI present (disabled tab) | absent | low priority |
| Open orders / order history / trade history | full, with failed≠empty states | History.tsx tabs wired to stale hooks | PARTIAL |
| Cancel order / cancel all | yes | hooks exist in vendored core | PARTIAL |
| Market list / search / favourites | yes | Markets.tsx with search + star icon | PARTIAL |

### Accounts & onboarding (the rebrand's core)
| Feature | OFE | MM | Evidence |
|---|---|---|---|
| Extension wallet connect (Polkadot-family) | yes | ConnectWallet.tsx (301 lines) | PARTIAL |
| Trading (proxy) account create/import/backup | full flow incl. Google Drive backup | hooks vendored, **no UI wiring: ConnectWallet has zero proxy-registration calls** | grep for `useAddProxyAccount` in ConnectWallet: 0 hits |
| One-signature onboarding (design's Phase 1) | absent (multi-step) | **ABSENT - the flagship design feature is not built** | Account Flow.dc.html is aspiration |
| One-balance model (design's Phase 2/3) | absent (two balances; hint + auto-move modal shipped this week) | ABSENT | |
| EVM wallet connect (wagmi/web3modal) | yes (bridge only) | deps present, Bridge.tsx has `BridgeWalletProvider` | PARTIAL |
| Trading password / unlock | yes | design mockup only | ABSENT |

### Funds movement
| Feature | OFE | MM | Evidence |
|---|---|---|---|
| Hyperbridge bridge in/out | full: failover RPC, auto-move from trading, human errors, fee flags | Bridge.tsx (305 lines) + `src/lib/hyperbridge` | PARTIAL - predates RPC failover + `describeRpcError` + fee flags; re-sync |
| Funding↔trading transfer | full + ready-to-claim | Transfer.tsx is a 38-line stub; Deposit.tsx has `useDeposit`/`useWithdraw` | PARTIAL |
| Ready-to-claim withdrawals | yes | absent | ABSENT |
| Faucet (testnet) | yes, with API key + address self-heal | absent | ABSENT - needed for testnet QA |
| Swap (PDEX acquisition) | via autoswap in bridge | Swap.tsx UI, unwired (no hooks) | PARTIAL |

### Everything else
| Feature | OFE | MM | Evidence |
|---|---|---|---|
| Balances page | full precision, formatDisplay | Balances.tsx + BalancesTable | PARTIAL |
| Notifications | engine events → toasts + inbox | `sonner` dep only | ABSENT |
| Rewards / LMP | yes (flag-gated) | Rewards.tsx stub (44 lines) | ABSENT - decide if in scope |
| Announcements / maintenance mode | runtime JSON system | absent | ABSENT |
| Legal / disclaimers / geo-block | yes | absent | ABSENT - required before mainnet |
| Cross-chain history signpost | shipped this week | absent | ABSENT |

## Parity summary

Roughly: **0 features DONE against today's backend** (all order flow blocked by
the stale core), **~14 PARTIAL** (UI built, wiring stale or thin), **~10
ABSENT** - of which the two flagship UX features (one-signature onboarding,
one-balance model) are absent *and* partially blocked on chain-side questions
(see ARCHITECTURE.md, "Chain-side dependencies").

The strategic read: MM is not "OFE minus some features" - it is a **UI shell in
the right shape** (Simple/Pro split, clean page structure, i18n) sitting on a
**data layer that no longer speaks the backend's language**. The work is
re-sync, then wire, then build the two flagship flows - not a rewrite.
