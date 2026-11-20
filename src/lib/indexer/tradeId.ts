// The app's trade id, `<seq>:<makerOrder>:<takerOrder>`: the gateway's trades (mapping.ts
// toUserTrade) and the indexer's VenueTrade.id (docs/INDEXER.md section 2) are both built by this,
// so "Your trades" can merge them without duplicates (docs/ARCHITECTURE.md 3.4). Decimal digits of
// each number, no padding. Import-free.
export const tradeId = (seq: string | number | bigint, makerOrder: string | number | bigint, takerOrder: string | number | bigint): string =>
  `${seq}:${makerOrder}:${takerOrder}`;
