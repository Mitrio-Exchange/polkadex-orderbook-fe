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
                 (live: book,      (custody: funds,  (history:      (chart candles,
                 trades, orders,   accounts, fills   trades,        reference
                 balances)         per snapshot)     transfers)     prices in USD)
```

| Piece | Who runs it | Holds | If it is down |
|---|---|---|---|
| Venue gateway, sequencer and verifiers | Venue operators | The live order book and the engine's own state, rebuilt from the public order log plus the chain | No new orders. History still shows from the indexer and the browser cache. Exit still works (P7). |
| Polkadex chain | The network | Funds, accounts, devices, snapshots and withdrawals; the fingerprints the validators sign over each snapshot's balances, orders and trades | Nothing works; nothing is lost |
| Indexer (SubQuery) | Anyone; we run one for mainnet and one for testnet | A query cache of the chain and of each snapshot's published trades and order outcomes, checked against the fingerprints on chain, rebuildable at any time | History shows what the browser already cached, labelled with its age |
| Public archive (IPFS mirror) | The venue's archiver | Order log segments, and per snapshot the ledger and the trades and order outcomes, each committed on chain | Exit and the indexer can use any other copy; every file is checked against the chain |
| Datafeed (`orderbook-addons/crypto-data-gateway-be`) | Us, on a small box | A cache of third-party prices only: the Advanced chart's candles and reference prices | The chart says "We could not load price history" and offers a retry, or keeps the candles it has and says updates are paused; USD estimates show "not known" (P5); trading is unaffected |

There is no row for "our database". That is objective O1.

---

## 2. Where each thing the user sees comes from

| Shown | Live source | History source | Cached in the browser |
|---|---|---|---|
| Markets, prices, 24h change | Gateway `ticker` stream | Indexer trades (for 24h when the gateway window is short) | Last values, for the first paint only |
| Order book | Gateway `book` stream | none (the book is live by nature) | no |
| Market trades | Gateway `trades` stream | Indexer trades by market | no |
| Chart candles (Advanced) | Datafeed, polled through the app's own `/datafeed` path | Datafeed, the same path | no; held in memory while the chart is open |
| Your balances | Gateway `balances` stream | Chain (exit and checks) | Last values, marked stale when offline |
| Your open orders | Gateway `orders` stream | none (open orders are live by nature) | no |
| Your trades | Gateway `trades` (recent) | **Indexer, from each snapshot's signed trades file (3.2)**, merged with the gateway's recent trades (3.4) | Yes, incremental by log position |
| Your past orders (placed, filled, cancelled) | Gateway (recent window) | Indexer, from the same file's order outcomes (3.5) | Yes |
| Deposits | Chain events | Indexer (`Deposited`) | Yes |
| Withdrawals | Gateway `withdrawals` stream and chain reads (in flight) | Indexer (`WithdrawalClaimed`: the moment it landed) | Yes |
| USD estimates | Datafeed | none | 5 minutes |

The gateway is used only for what is live. Anything the user may come back to
next month comes from the chain through the indexer.

Chart candles are the one exception (CEO decision, 2026-12-22, issue #382): they
come from the datafeed, not from this market's own trades. A market the datafeed
does not know, such as a test pair, has no candles. The Simple view's line of
recent prices uses the venue's own trades.

---

## 3. Trades on chain (decision D1, decided 2026-10-29)

### 3.1 The problem

The venue commits its whole order log to the chain: every accepted snapshot
carries `order_log_hash`, the head of a hash chain over the log (engine spec
section 6), and the archiver publishes the log in content-addressed segments.
But the log holds orders, not trades. Trades only come out of replaying the
matching engine over it, and an indexer should not have to run the engine.

### 3.2 The decision: each snapshot publishes its trades, signed like the balances

Decided by the CEO on 2026-10-29, built by the venue team as ruling 79, and in
this repository since venue PR #33 (`venue/api-d36488f`) merged on 2026-11-19:

- Each snapshot publishes `snapshots/<id>/outcomes.scale`, its **fills and
  order outcomes** (what became of each order in that snapshot, including
  orders the engine refused, which sit in the log looking placed), next to the
  `ledger.scale` it already publishes, in the public archive mirrored on IPFS.
  The file is `SCALE(Vec<OutcomeRecord>)`, defined in the venue repository's
  `formats.md` section 10.
- The snapshot summary the validators sign carries **`outcomes_root`**, the
  root over that file, as it carries `balance_root`. The summary is now 198
  bytes, `outcomes_root` last (`src/venue/codec.ts` `encodeSummary`,
  `decodeSummary`). A verifier that computes a different root does not sign,
  so an accepted snapshot proves the file.
- The indexer reads the file and indexes it only when the root of its tree
  equals `Snapshots(id).summary.outcomes_root`, then records the rows. No
  replay, no engine, and it gets order history too.

The venue team confirmed this on 2026-10-29 (Slack, #polkadex-team). The log's
segment format is already fixed in the venue repository's `formats.md`,
sections 4 to 6 and 9. A test window for the file is in the venue repository's
`docs/outcomes-vectors.json`, not yet copied here (question Q8).

So every trade is provably one the validators agreed, the chain holds the
proof, the data is public and mirrored, and the indexer is a cache anyone can
rebuild. No database of ours holds a record that exists nowhere else
(objective O1). `INDEXER.md` section 1 carries the file, its root and the
check; its `VenueTrade` and `VenueOrder` fields stay unconfirmed until
`formats.md` section 10 is read.

### 3.3 Why not the trades themselves in blocks

Considered and rejected on 2026-10-29. The venue team's numbers: a fill is 150
to 190 bytes; a mainnet block is 12 seconds with 3.9 MB for normal calls; at
2,000 fills a second that is 3.6 to 4.6 MB a block, a full block or more, and
about 30 GB a day kept forever. Fine under a fill a second; it does not scale.
A root per snapshot costs the chain
32 bytes whatever the volume.

### 3.4 The app merges live and indexed trades

Trades reach the indexer when their snapshot is accepted, minutes after they
happen. "Your trades" therefore merges the gateway's recent trades
(`GET /v1/trades`, live) with the indexer's, deduped by the id the app already
uses (`seq:makerOrder:takerOrder`), and sorted by the trade's own time (the
file must carry it; the block time is the snapshot's, not the trade's). Until
the indexer has trades, the gateway's recent window is shown alone, labelled
("Showing your latest 500 trades").

### 3.5 Past orders

The order outcomes in the same file give "your past orders" (placed, filled,
cancelled, closed) from the indexer as well, so History needs the gateway only
for what is still open.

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

How sprint 3 built it (`src/lib/indexer`, not yet read by any screen):

| Module | Does |
|---|---|
| `src/config/indexer.ts` | `INDEXER_URL` as `none`, `ready` or `invalid`. Empty is `none`, a supported state. A static (IPFS) build needs an absolute https URL (`ipfsBuildProblems`) |
| `account.ts` | An SS58 address with prefix 42 or 88, or a 32-byte hex key, to lowercase `0x` hex. Any other prefix is refused, not re-read |
| `client.ts`, `queries.ts`, `rows.ts` | Plain `fetch` POST of the `INDEXER.md` section 3 queries; every row checked at the boundary (`INDEXER.md` section 5); a bad page refused whole; every call resolves to a classified result (network, timeout, aborted, http, graphql, malformed), never a throw. 100 rows a page, at most 20 pages a refresh, 15 seconds a request |
| `cache.ts` | One list per chain (genesis), account (hex) and kind (trades, orders, deposits, withdrawals): its rows, the GraphQL cursor, the position that cursor stands at (trades: `seq` and `fill`), the last refresh time and whether pages remain. Deduped by id; for orders the newest row per id (time, then snapshot) wins. Rows read before a failure are kept and the cursor moves past them; the refresh time moves only on a refresh without a failure |
| `idbStore.ts` | The IndexedDB adapter behind the cache's small storage interface. No IndexedDB, an open that throws, errors, is blocked or does not answer in 5 seconds, or any later failure: the lists live in memory for the session, and every returned state says which (`storage: { kind: "memory", reason }`) |
| `coverage.ts` | `noIndexer`, `misconfigured`, `checking`, `wrongChain`, `upToDate` (as of a time), `catchingUp` (blocks behind, or pages still to read), `unreachable` (cached rows from a time), `unreachableEmpty`. Structured; the words come in sprint 7 |
| `merge.ts` | Section 3.4: gateway and indexed trades deduped by `tradeId` (`tradeId.ts`, which the gateway mapping now uses too), sorted by the trade's time, then `seq`, then `fill`, each row marked `gateway` or `indexer`; the indexer's row wins a duplicate |

The indexer must also say which chain it serves: the health query reads
SubQuery's `_metadata.genesisHash`, and `coverage.ts` returns `wrongChain` when
it is not `VENUE_GENESIS_HASH`, because one hex key is the same account on
every chain.

---

## 5. Code map

| Path | Owns | Rule |
|---|---|---|
| `src/venue/` | The venue API layer: REST, streams, codec, signing, nonces, claims, exit, sponsor | The venue team's. Changes arrive as their PRs. Screens never import it directly. |
| `src/core/utils/orderbookService/venue/` | The service the hooks call; turns wire types into app types | The only caller of `src/venue/` |
| `src/core/` | Providers and hooks | No `process.env` (guard) |
| `src/lib/indexer/` | Indexer client, browser cache, coverage and the trade merge (section 4) | Import-free logic, tested without a DOM; never imports `src/venue` |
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
| `SERVER_BASE_URL` | The datafeed (chart candles and reference prices) | no; empty means no candles, which the chart says, and no USD estimates |
| `IS_BRIDGE_ENABLED`, `HYPERBRIDGE_*`, `BRIDGE_*` | Adding funds from other networks | no |

`.env.example` documents each key in full. A build missing a required key stops
and names it.

---

## 7. Hosting

The app is a static bundle. It can be served from our domain, from any web host,
or from IPFS (venue ruling 75: the gateway answers any origin). Governance can
pin a build's IPFS hash on chain (`frontend_cid`) so the exit screen stays
reachable if our domain is not.

---

## 8. The device key and what protects it (story D1, decision K1)

Each device trades with its own key, a proxy of the user's wallet on the venue
pallet (`ProxyOwner`, `ProxyScope`). Under decision K1 (2026-12-24, #99) the
on-chain limits stay, and a person can also lock the key:

- **Where it lives.** The key is generated in this browser and stored in this
  origin's local keyring (`localStorage`) **with no password**: setup, and
  adding a key from its recovery phrase, store it with an empty one. A key
  restored from a backup file is stored under that file's password, and a key
  the person locked (below) under that lock. Both ask after each page load. A key with no password is not
  encrypted in any way that matters, and no screen, copy deck or legal page may say it is (sprint 4 checked
  `src/copy`, the components and `src/config/legal.ts`; `UNLOCK` says only that
  the key is in this browser and what it can do).
- **The lock (#403).** `lib/account/keyLock.ts` stores the key again under a
  password the person types, or one a passkey works out (`lib/account/passkey.ts`:
  WebAuthn's PRF extension, then HKDF). The record keeps the passkey's id and a
  salt, which are public, never the password. The new record is opened once
  before it replaces the old one. A backup file never carries the lock.
- **Who can use it.** While the key is open, any script that runs on this origin,
  and any browser extension with access to the page, can use it. With no lock
  that is always. With a lock it is from the first unlock until the page closes,
  and what is stored cannot be used without the lock. A script that is on the page
  while the key is open can also read it, keep a copy, and use that copy until the
  key's access ends on the chain. The lock does not undo that: removing the device
  does.
- **What a locked key changes.** The account's live updates need the key once in
  each new tab, so they wait. `lib/account/lockedOut.ts` holds that one fact, and
  `LockedNotice` asks for the key on every page. A lock changed in another tab is
  picked up from the browser's storage (`lib/account/followStoredKeys.ts`).
- **What it can do.** Only what its on-chain scope allows (decision D7): trade
  the markets priced in one coin, up to 1,000 of that coin a trade and 5,000
  over the rolling window (1,000 in a beta release), until it expires after 90 windows. The limits are
  enforced by the pallet and the engine, not by this app.
- **What it can never do.** Send funds out. Withdrawals are signed by the
  wallet itself, never by the device key, so a stolen key can lose money by
  trading badly within its limits but cannot take the funds.
- **The backstop.** A Content-Security-Policy (sprint 13, story D2) limits which
  scripts can run on the origin. Until it is enforced, the D7 limits are the
  only protection, and the copy says so.
- **Losing it.** Clearing the browser's data deletes the key. The funds are not
  lost: they are the wallet's, and the user sets up the device again. The done
  screen offers an encrypted backup file (a password chosen for the file) and
  never shows the recovery phrase.
- **The phrase is not kept.** The recovery phrase exists only while the review
  is open; once the key is stored, no component or provider state holds it (the
  provider's `tempMnemonic` was removed in the review of sprint 4, and a test
  scans the rendered tree's state for it).
- **Always scoped.** No path registers a key without the reviewed limits:
  `useAddProxyAccount` refuses a request with no approval (the old unscoped
  `addProxy` branch was removed in the review of sprint 4).
- **Importing one.** A key added from its recovery phrase may have older or
  wider limits, or none. The wallet is chosen first, then the key's limits are
  read from the chain for that wallet and shown before it is stored. When they
  cannot be read, or the key has no limits at all, the user must tick that they
  accept it (`lib/account/importedKey.ts`).

A non-extractable WebCrypto key, the other alternative K1 listed, is not possible:
browsers have no sr25519. Copying the key to a cloud account is ruled out too: it
is one key for each device, and removing a shared one would remove them all.
