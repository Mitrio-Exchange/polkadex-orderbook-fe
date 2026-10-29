# Polkadex Orderbook: architecture

How the app gets every piece of data it shows, and why no server of ours has to
keep a record that exists nowhere else (objective O1 in `PRODUCT.md`).

---

## 1. The pieces

```
                 ┌────────────────────────── browser ───────────────────────────┐
                 │  screens (src/pages, src/features, src/components, src/ui)   │
                 │        │ hooks and providers (src/core)                       │
                 │        ▼                                                      │
                 │  venue service ── src/venue (the venue team's API layer)     │
                 │  indexer client ─ src/lib/indexer  ──► browser cache (IndexedDB)
                 │  chain reads ──── polkadot.js ApiPromise                     │
                 │  datafeed client  src/lib/chart                              │
                 └───────┬──────────────┬───────────────┬──────────────┬────────┘
                         │              │               │              │
                 venue gateway     Polkadex chain    indexer        datafeed
                 (live: book,      (custody: funds,  (history:      (reference
                 trades, orders,   accounts, fills   trades,        prices for
                 balances)         per snapshot)     transfers)     majors, USD)
```

| Piece | Who runs it | Holds | If it is down |
|---|---|---|---|
| Venue gateway, sequencer and verifiers | Venue operators | The live order book and the engine's own state, rebuilt from the public order log plus the chain | No new orders. History still shows from the indexer and the browser cache. Exit still works (P7). |
| Polkadex chain | The network | Funds, accounts, devices, snapshots and withdrawals; a hash of every order and trade; the trades themselves under option A of decision D1 | Nothing works; nothing is lost |
| Indexer (SubQuery) | Anyone; we run one for mainnet and one for testnet | A query cache of the chain (and, under option B, of the public order log it verifies against the chain), rebuildable at any time | History shows what the browser already cached, labelled with its age |
| Public archive (IPFS mirror) | The venue's archiver | Order log segments and ledger snapshots, content addressed and committed on chain | Exit can use any other copy; the order log is still verifiable from any mirror |
| Datafeed (`orderbook-addons/crypto-data-gateway-be`) | Us, on a small box | A cache of third-party reference prices only | USD estimates show "not known" (P5); trading is unaffected |

There is no row for "our database". That is objective O1.

---

## 2. Where each thing the user sees comes from

| Shown | Live source | History source | Cached in the browser |
|---|---|---|---|
| Markets, prices, 24h change | Gateway `ticker` stream | Indexer trades (for 24h when the gateway window is short) | Last values, for the first paint only |
| Order book | Gateway `book` stream | none (the book is live by nature) | no |
| Market trades and candles | Gateway `trades` stream | Indexer trades by market | Candles per market and interval |
| Your balances | Gateway `balances` stream | Chain (exit and checks) | Last values, marked stale when offline |
| Your open orders | Gateway `orders` stream | none (open orders are live by nature) | no |
| Your trades | Gateway `trades` (recent) | **Indexer (decision D1)**, merged with the gateway's recent trades (3.4) | Yes, incremental by log position |
| Your past orders (placed, cancelled) | Gateway (recent window) | Indexer, from the public order log (3.5) | Yes |
| Deposits | Chain events | Indexer (`Deposited`) | Yes |
| Withdrawals | Gateway `withdrawals` stream and chain reads (in flight) | Indexer (`WithdrawalClaimed`: the moment it landed) | Yes |
| USD estimates | Datafeed | none | 5 minutes |

The gateway is used only for what is live. Anything the user may come back to
next month comes from the chain through the indexer.

---

## 3. Trades on chain (decision D1)

### 3.1 What exists today

The venue already commits the whole order log to the chain: every accepted
snapshot carries `order_log_hash`, the head of a hash chain over every order,
cancel and fill (engine spec section 6). The log itself is published by the
archiver in content-addressed segments, mirrored on IPFS. So the history is
verifiable by anyone, and no database of ours holds it; but the trades
themselves are not in the chain's blocks.

### 3.2 Option B (recommended first): index the public order log

The indexer follows the chain, reads each accepted snapshot's `order_log_hash`,
fetches the matching log segments from the public archive (or any mirror),
checks their hash chain against the hash on chain, and records the fills. No
protocol change; it can be built as soon as the segment format is fixed. Every
fill row is provably part of a log the operators signed on chain. Objective O1
holds: the chain commits, the archive is public and mirrored, the indexer is a
rebuildable cache.

### 3.3 Option A (if the CEO wants trades inside blocks): fills as call data

The venue also posts each snapshot's fills on chain as call data (not storage,
so state does not grow), in chunks that fit the block weight, bound to a root
the operators sign separately (for example a `vsop-fills` message), so the
existing snapshot summary, its signed message and the exit vectors do not
change. This is the venue team's design to make (ask V1); the requirements are:

- every fill in a block, and provably one the operators agreed;
- each fill carries its own time (`ts_ms` from the order log), because fills
  reach the chain only when a snapshot is accepted, minutes after they happen;
- a fill is identified by its log entry and maker order (one taker entry can
  fill against several makers);
- the market is the venue's market id, `(base, quote)` asset ids, not a number.

A rough size is 150 bytes a fill before compression: 10,000 fills a day is about
1.5 MB of block data a day; at the engine's peak target it would need chunking
across blocks. That cost is why B comes first.

### 3.4 Either way: the app merges live and indexed trades

The indexer lags by one snapshot (minutes). "Your trades" therefore merges the
gateway's recent trades (`GET /v1/trades`, live) with the indexer's, deduped by
the same id the app already uses (`seq:makerOrder:takerOrder`), and sorted by
the trade's own time. Until the indexer has trades, the gateway's recent window
is shown alone, labelled ("Showing your latest 500 trades").

### 3.5 Orders that never filled

Placed and cancelled orders that never traded move no money. They are in the
public order log, so the indexer can serve them with option B. Until it does,
History shows past orders from the gateway's recent window with the same label.

## 4. The indexer and the browser cache

The indexer is a SubQuery project over the Polkadex chain. Its schema, the
queries the app sends and how to stand one up for the testnet are in
`INDEXER.md`. The app reads it with plain GraphQL over HTTPS (`src/lib/indexer`)
from `INDEXER_URL`. Empty means "no indexer": History says what it can show
without one.

The browser cache is an IndexedDB store per chain (genesis hash) and account.
Each list keeps the indexer's cursor for the last row it has read (for trades,
the log position, never the block: one snapshot's fills share a block); a
refresh asks only for newer rows. A cached list always shows its age ("Updated 2 minutes ago") and is never
shown as live. The cache is a convenience: clearing it loses nothing.

---

## 5. Code map

| Path | Owns | Rule |
|---|---|---|
| `src/venue/` | The venue API layer: REST, streams, codec, signing, nonces, claims, exit, sponsor | The venue team's. Changes arrive as their PRs. Screens never import it directly. |
| `src/core/utils/orderbookService/venue/` | The service the hooks call; turns wire types into app types | The only caller of `src/venue/` |
| `src/core/` | Providers and hooks | No `process.env` (guard) |
| `src/lib/indexer/` | Indexer client and cache | Import-free logic, tested without a DOM |
| `src/lib/trade/` | Pure trading maths: spend to quantity, price guard, previews | No React, no I/O |
| `src/copy/` | Every user-facing sentence and the plain-language terms | Reading-level and banned-phrase checks run on it |
| `src/config/brand.ts` | Product name, chain name, token symbol | The only place they are typed (guard) |
| `src/index.css` | Colour tokens | The only place colours are set |
| `src/pages`, `src/features`, `src/components`, `src/ui` | Screens and components | Read words from `src/copy`, colours from tokens |

---

## 6. Settings (env)

| Key | What | Required |
|---|---|---|
| `VENUE_GATEWAY_URL`, `VENUE_RPC_URL`, `VENUE_GENESIS_HASH`, `VENUE_ID`, `VENUE_PALLET` | The venue and its chain | yes |
| `VENUE_GATEWAY_WS_URL`, `VENUE_NATIVE_SYMBOL`, `VENUE_NATIVE_DECIMALS`, `VENUE_SPONSORED_REGISTRATION` | Venue details | no |
| `INDEXER_URL` | The SubQuery GraphQL endpoint for history | no; empty means gateway-only history, labelled |
| `SERVER_BASE_URL` | The datafeed (reference prices) | no; empty means no USD estimates |
| `IS_BRIDGE_ENABLED`, `HYPERBRIDGE_*`, `BRIDGE_*` | Adding funds from other networks | no |

`.env.example` documents each key in full. A build missing a required key stops
and names it.

---

## 7. Hosting

The app is a static bundle. It can be served from our domain, from any web host,
or from IPFS (venue ruling 75: the gateway answers any origin). Governance can
pin a build's IPFS hash on chain (`frontend_cid`) so the exit screen stays
reachable if our domain is not.
