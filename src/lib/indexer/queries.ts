// The GraphQL the app sends, exactly as docs/INDEXER.md section 3 states it. A test reads INDEXER.md
// and checks every selection against the entity's fields there, so the two cannot drift apart.
import type { HistoryKind } from "./types";

export const TRADE_FIELDS =
  "id seq fill snapshotId blockNumber tsMs market price lots quoteAmount makerSide maker makerOrder makerFee taker takerOrder takerFee revoked";
export const ORDER_FIELDS = "id snapshotId account market side type price lots filledLots outcome reason tsMs revoked";
export const DEPOSIT_FIELDS = "id blockNumber timestamp extrinsicHash account asset amount";
export const WITHDRAWAL_FIELDS = "id snapshotId index blockNumber timestamp extrinsicHash account recipient asset amount";

const PAGE = "pageInfo { hasNextPage endCursor }";

// Both sides of the book, by log position: one snapshot's fills share a block, so a block cursor
// would skip rows.
export const MY_TRADES = `query MyTrades($account: String!, $after: Cursor, $first: Int!) {
  venueTrades(
    first: $first
    after: $after
    orderBy: [SEQ_ASC, FILL_ASC]
    filter: { or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }] }
  ) {
    nodes { ${TRADE_FIELDS} }
    ${PAGE}
  }
}`;

// The filter applies the account and both date bounds before pagination.
export const TRADE_RANGE = `query TradeRange($account: String!, $fromMs: BigFloat!, $throughMs: BigFloat!, $after: Cursor, $first: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueTrades(first: $first, after: $after, orderBy: [SEQ_ASC, FILL_ASC],
    filter: { or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }],
      tsMs: { greaterThanOrEqualTo: $fromMs, lessThanOrEqualTo: $throughMs } }) {
    nodes { ${TRADE_FIELDS} }
    ${PAGE}
  }
}`;

// An order appears again when a later snapshot reports a new outcome; the newest row wins. Paged by
// snapshot, because a newly indexed row always belongs to a later snapshot than every row already
// read; paging by time could skip a new row that shares the cursor's time and sorts before it.
export const MY_ORDERS = `query MyOrders($account: String!, $after: Cursor, $first: Int!) {
  venueOrders(
    first: $first
    after: $after
    orderBy: [SNAPSHOT_ID_ASC, ID_ASC]
    filter: { account: { equalTo: $account } }
  ) {
    nodes { ${ORDER_FIELDS} }
    ${PAGE}
  }
}`;

// Keep the runner-up to detect conflicting or unordered revisions of the same order.
export const ORDER_RECORD = `query OrderRecord($account: String!, $market: String!, $id: String!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueOrders(first: 2, orderBy: [SNAPSHOT_ID_DESC],
    filter: { account: { equalTo: $account }, market: { equalTo: $market }, id: { equalTo: $id } }) {
    nodes { ${ORDER_FIELDS} }
    ${PAGE}
  }
}`;

export const ORDER_RANGE = `query OrderRange($account: String!, $fromMs: BigFloat!, $throughMs: BigFloat!, $after: Cursor, $first: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueOrders(first: $first, after: $after, orderBy: [SNAPSHOT_ID_ASC, ID_ASC],
    filter: { account: { equalTo: $account },
      tsMs: { greaterThanOrEqualTo: $fromMs, lessThanOrEqualTo: $throughMs } }) {
    nodes { ${ORDER_FIELDS} }
    ${PAGE}
  }
}`;

export const MY_DEPOSITS = `query MyDeposits($account: String!, $after: Cursor, $first: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueDeposits(
    first: $first
    after: $after
    orderBy: [BLOCK_NUMBER_ASC, ID_ASC]
    filter: { account: { equalTo: $account } }
  ) {
    nodes { ${DEPOSIT_FIELDS} }
    ${PAGE}
  }
}`;

export const MY_WITHDRAWALS = `query MyWithdrawals($account: String!, $after: Cursor, $first: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueWithdrawals(
    first: $first
    after: $after
    orderBy: [BLOCK_NUMBER_ASC, ID_ASC]
    filter: { account: { equalTo: $account } }
  ) {
    nodes { ${WITHDRAWAL_FIELDS} }
    ${PAGE}
  }
}`;

// What History shows is read from the newest record back. The cached lists above go forward, so that
// a refresh can resume where it stopped.
const newest = (query: string, name: string) =>
  query.replace(/^query \w+/, `query ${name}`).replace("[BLOCK_NUMBER_ASC, ID_ASC]", "[BLOCK_NUMBER_DESC, ID_DESC]");
export const NEWEST_QUERY = {
  deposits: newest(MY_DEPOSITS, "NewestDeposits"),
  withdrawals: newest(MY_WITHDRAWALS, "NewestWithdrawals"),
} as const;

// Recheck the network in the response that carries the event.
export const COLLECTION_RECORD = `query CollectionRecord($account: String!, $snapshotId: BigFloat!, $index: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight }
  venueWithdrawals(
    first: 1
    filter: { account: { equalTo: $account }, snapshotId: { equalTo: $snapshotId }, index: { equalTo: $index } }
  ) {
    nodes { ${WITHDRAWAL_FIELDS} }
    ${PAGE}
  }
}`;

// A market's trades for candles. SubQuery stores a BigInt field as Postgres numeric, which
// PostGraphile exposes as BigFloat, so the filter variable is BigFloat, sent as digits.
export const MARKET_TRADES = `query MarketTrades($market: String!, $fromMs: BigFloat!, $after: Cursor, $first: Int!) {
  venueTrades(
    first: $first
    after: $after
    orderBy: [SEQ_ASC, FILL_ASC]
    filter: { market: { equalTo: $market }, tsMs: { greaterThanOrEqualTo: $fromMs } }
  ) {
    nodes { ${TRADE_FIELDS} }
    ${PAGE}
  }
}`;

// genesisHash and deployments are SubQuery's own _metadata fields: the app refuses history from
// another chain, and reads a list again from the start when the indexer was rebuilt.
export const HEALTH = `query Health {
  _metadata { lastProcessedHeight targetHeight genesisHash deployments }
}`;

// Every revoked snapshot's id, so rows the browser cached before a revoke are marked too: the
// indexer marks a revoked snapshot's rows in place, and a list's cursor has usually passed them.
export const REVOKED_SNAPSHOTS = `query RevokedSnapshots($after: Cursor, $first: Int!) {
  _metadata { genesisHash lastProcessedHeight targetHeight deployments }
  venueSnapshots(
    first: $first
    after: $after
    orderBy: [ID_ASC]
    filter: { revoked: { equalTo: true } }
  ) {
    nodes { id }
    ${PAGE}
  }
}`;

// The connection each kind's query reads.
export const CONNECTION: Record<HistoryKind, string> = {
  trades: "venueTrades",
  orders: "venueOrders",
  deposits: "venueDeposits",
  withdrawals: "venueWithdrawals",
};

export const MY_QUERY: Record<HistoryKind, string> = {
  trades: MY_TRADES,
  orders: MY_ORDERS,
  deposits: MY_DEPOSITS,
  withdrawals: MY_WITHDRAWALS,
};
