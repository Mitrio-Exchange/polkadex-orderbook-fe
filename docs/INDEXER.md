# The indexer the app reads

The app reads history (trades, deposits, withdrawals) from a SubQuery indexer
over the Polkadex chain, at `INDEXER_URL`. This document is the contract: the
entities and queries the app sends, so whoever runs the indexer (mainnet is
live; the testnet one is to be set up) knows exactly what to serve.

The indexer is a cache of the chain. It must be possible to drop its database and
rebuild it from the chain alone. Nothing in it may come from anywhere else.

---

## 1. Source events

The mainnet indexer that is live today (`orderbook-addons/subquery-indexer`)
indexes the retired `ocex` pallet. It gives the new app nothing until it has
handlers for the venue settlement pallet, and the venue pallet is not on
mainnet yet (open question Q2). The testnet indexer is the first one that
matters.

**Start block.** The venue pallet's arrival on mainnet is not fixed yet: the
earliest is the release after spec 393, staged on the testnet first, and the
venue team posts the block when it enacts. Start the mainnet indexer at the
first block whose metadata has the pallet (open question Q2).

From the venue settlement pallet (`VENUE_PALLET`, `VenueSettlement` on the
testnet). The September specification is the only written list here and the
pallet has grown since (disputes, revoked snapshots, device limits, deposits on
someone else's behalf, claims to another account, governance snapshots), so the
handler author works from the current pallet's event list, not this table:

| Event (current pallet name to confirm) | Becomes |
|---|---|
| account registered | `VenueAccount` |
| device key added, removed, limits set | `VenueDevice` |
| deposited (including deposits for another account and bridge arrivals, which have no extrinsic hash of their own) | `VenueDeposit` |
| withdrawal claimed (to self or to another account) | `VenueWithdrawal` |
| market configured | `VenueMarket` |
| snapshot accepted, governance snapshot accepted, snapshot revoked | `VenueSnapshot` |
| dispute opened, resolved | `VenueDispute` |
| halted, resumed | `VenueStatus` |
| each accepted snapshot's `outcomes.scale`, from the archive, checked against the summary's `outcomes_root` (`ARCHITECTURE.md` 3.2) | `VenueTrade`, `VenueOrder` |

A snapshot event does not carry the summary's fields: the handler reads
`Snapshots(id)` (or the call's arguments) for `last_block`, `order_log_hash`
and `outcomes_root`.

**The outcomes file** (venue ruling 79, in this repository since venue PR #33,
merged 2026-11-19; `src/venue/README.md`, "The venue at d36488f"):

| | |
|---|---|
| File | `snapshots/<id>/outcomes.scale` in the archive, next to that snapshot's `ledger.scale` (`VenueEndpoints.archive_url`, or an IPFS mirror) |
| Format | `SCALE(Vec<OutcomeRecord>)`, defined in the venue repository's `formats.md` section 10 |
| Root | `outcomes_root`, the last field of the snapshot summary: 198 bytes (four `u64`, three `H256`, a `u32`, a `u16`, `state_root`, `outcomes_root`), 247 bytes of signing preimage. `src/venue/codec.ts` `encodeSummary` and `decodeSummary` are its codec, replayed against `src/venue/fixtures/signing-vectors.json`. On chain it is `Snapshots(id).summary.outcomesRoot` as polkadot.js names it |
| Rule | Index a snapshot's file only when the root of its tree equals `Snapshots(id).summary.outcomes_root`. A file that does not match is never indexed; the snapshot is retried from another mirror. A revoked snapshot's rows are marked, not deleted |
| Test window | One window in the venue repository's `docs/outcomes-vectors.json`, for a handler's tests. Not in this repository yet: ask the venue team to copy it into `src/venue/fixtures` (question Q8), so the app's fixture and the indexer handler share one vector |

How the tree over the records is built (leaf encoding, hashing, order) is in
`formats.md` section 10, which this repository has not seen; take it from
there, not from `ledger.scale`'s tree.

Only finalised blocks: `unfinalizedBlocks: false` in the project, so a reorg
never shows a deposit that did not happen.

Accounts are stored as hex public keys, not addresses. The gateway writes
addresses with the generic prefix (42) and Polkadex renders them with its own
(88); a text match between the two fails. The app sends the hex key.

The existing transfer, asset and staking handlers can stay.

---

## 2. Entities (schema.graphql)

Amounts are strings of the chain's integer units. Prices are the venue's raw
price (quote smallest units per lot) and quantities are lots; the app applies
the market's terms. Ids are stable so a re-index produces the same rows.

**Not yet confirmed.** `VenueTrade` and `VenueOrder` below were written before
the file existed, from what the app needs. Every field that comes from the
outcomes file is unconfirmed until `formats.md` section 10 (`OutcomeRecord`) is
read: whether a record carries each fill as well as each order's outcome, the
names and units of price, lots and fees, the outcome and reason names, and
whether the order log's time (`tsMs`) is in it. Fields from the chain
(`snapshotId`, `blockNumber`) and the app's ids (`seq:makerOrder:takerOrder`)
stand. Do not add fields until the format is read; change these to match it.

```graphql
type VenueTrade @entity {
  id: ID!                    # "<seq>:<makerOrder>:<takerOrder>", the app's trade id
  seq: BigInt! @index        # order log position of the taker entry
  fill: Int!                 # position of this fill within that entry
  snapshotId: BigInt! @index
  blockNumber: BigInt! @index   # where it became visible on chain
  tsMs: BigInt! @index       # when it traded (the order log's time)
  market: String! @index     # the venue's market id text, e.g. "native_local:7"
  price: String!
  lots: String!
  quoteAmount: String!
  makerSide: String!         # "buy" | "sell"
  maker: String! @index      # hex public key
  makerOrder: BigInt!
  makerFee: String!          # in the asset the maker received
  taker: String! @index
  takerOrder: BigInt!
  takerFee: String!          # in the asset the taker received
}

type VenueOrder @entity {
  id: ID!                    # the order's id: the seq of the entry that accepted it
  snapshotId: BigInt! @index # the snapshot whose file reported this outcome
  account: String! @index    # hex public key of the main account
  market: String! @index
  side: String!              # "buy" | "sell"
  type: String!              # "limit" | "market"
  price: String              # raw, limit orders only
  lots: String!
  filledLots: String!
  outcome: String!           # "resting" | "filled" | "cancelled" | "closed", as the venue names them
  reason: String             # why it closed, when it did
  tsMs: BigInt! @index       # when the outcome happened (the order log's time)
}

type VenueDeposit @entity {
  id: ID!                    # "<blockNumber>-<eventIndex>"
  blockNumber: BigInt! @index
  timestamp: Date! @index
  extrinsicHash: String      # empty for bridge arrivals
  account: String! @index    # hex public key
  asset: String! @index      # "native" or "local:<id>", as the gateway writes it
  amount: String!
}

type VenueWithdrawal @entity {
  id: ID!                    # "<snapshotId>-<index>"
  snapshotId: BigInt! @index
  index: Int!
  blockNumber: BigInt! @index   # where it was claimed
  timestamp: Date! @index
  extrinsicHash: String
  account: String! @index       # whose withdrawal it was
  recipient: String!            # where it went
  asset: String! @index
  amount: String!
}

type VenueMarket @entity {
  id: ID!                    # the venue's market id text
  base: String!
  quote: String!
  blockNumber: BigInt!
}

type VenueSnapshot @entity {
  id: ID!                    # snapshot id
  blockNumber: BigInt! @index
  timestamp: Date! @index
  lastBlock: BigInt!
  orderLogHash: String!
  outcomesRoot: String!      # the summary's outcomes_root (ruling 79); the outcomes file is checked against it
  withdrawalCount: Int!
  revoked: Boolean!
}
```

Withdrawal requests and their returns to the balance happen off chain, so the
indexer cannot show them; the app shows in-flight withdrawals from the gateway.

---

## 3. Queries the app sends

Trades page by log position with GraphQL cursors, because one snapshot's fills
share a block and a block cursor would skip rows. Transfers page by block,
which is safe because each event has its own index.

**My trades** (both sides of the book):

```graphql
query MyTrades($account: String!, $after: Cursor, $first: Int!) {
  venueTrades(
    first: $first
    after: $after
    orderBy: [SEQ_ASC, FILL_ASC]
    filter: { or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }] }
  ) {
    nodes { id seq fill snapshotId blockNumber tsMs market price lots quoteAmount
            makerSide maker makerOrder makerFee taker takerOrder takerFee }
    pageInfo { hasNextPage endCursor }
  }
}
```

**My past orders:** `venueOrders` filtered by `account`, ordered by
`[TS_MS_ASC, ID_ASC]`, with the same cursor paging. An order can appear in more
than one snapshot's file as it changes; the newest row wins.

**My transfers:** `venueDeposits` and `venueWithdrawals` filtered by `account`,
ordered by `[BLOCK_NUMBER_ASC, ID_ASC]`, with the same cursor paging.

**A market's trades for candles:** `venueTrades` filtered by `market` and
`tsMs: { greaterThanOrEqualTo: $fromMs }`, ordered by `[SEQ_ASC, FILL_ASC]`.

**Health:** `_metadata { lastProcessedHeight targetHeight }`, which the app uses
to say "History is up to date" or "History is catching up".

The query service is public and has no rate limit of its own; put it behind the
same proxy limits as the gateway.

---

## 4. Standing one up for the testnet

1. On the testnet host, beside the node (`ws://127.0.0.1:9944`).
2. Add the venue handlers to `orderbook-addons/subquery-indexer` (or a new
   project beside it), with the chain's genesis hash and the block the venue
   pallet was added as the start block.
3. Serve the query service over HTTPS with CORS open to the app's origin (or
   any origin, as the gateway does).
4. Put the URL in the app's `.env` as `INDEXER_URL`.

Until there is a testnet indexer, leave `INDEXER_URL` empty. History then shows
the gateway's recent window and says so.
