// "Your trades" as one list (docs/ARCHITECTURE.md 3.4): the gateway's recent trades, which are live,
// merged with the indexer's, which arrive when their snapshot is accepted. Deduped by the app's trade
// id `seq:makerOrder:takerOrder` (mapping.ts toUserTrade builds it the same way, from the same three
// numbers), sorted by the trade's own time, then by log position, and each row says where it came
// from. A trade both sources have is the indexer's row: its evidence is checked separately (B4).
//
// The gateway's trade (api.md section 8) has no fill index, so a gateway-only row is placed after
// the indexer's rows at the same time and seq, then by id; the indexer's fill orders the rest.
// Import-free apart from the types.
import { tradeId } from "./tradeId";
import type { VerifiedOutcomeWindow } from "./outcomes";
import type { IndexedTrade } from "./types";

// What the merge needs of a gateway trade. The gateway's wire trade (src/venue/wire.ts `Trade`) fits
// this shape as it is; fromAppTrade reads the app's Trade (orderbookService/types.ts).
export type GatewayTradeKey = { id: string; seq: bigint; tsMs: number };

export type MergedTrade<G> =
  // proven: a snapshot the validators signed carries this trade, the revoked snapshots were read in
  // this refresh, and its snapshot is not among them.
  | { source: "indexer"; id: string; tsMs: number; trade: IndexedTrade; proven: boolean }
  | { source: "gateway"; id: string; tsMs: number; trade: G };

const ID = /^(0|[1-9][0-9]*):(0|[1-9][0-9]*):(0|[1-9][0-9]*)$/;

// The gateway's wire trade: seq, maker_order_id, taker_order_id and ts_ms are safe integers.
export const fromWireTrade = (w: { seq: number; ts_ms: number; maker_order_id: number; taker_order_id: number }): GatewayTradeKey | null =>
  [w.seq, w.ts_ms, w.maker_order_id, w.taker_order_id].every((n) => Number.isSafeInteger(n) && n >= 0)
    ? { id: tradeId(w.seq, w.maker_order_id, w.taker_order_id), seq: BigInt(w.seq), tsMs: w.ts_ms }
    : null;

// The app's Trade: the id carries the seq; the time is a Date.
export const fromAppTrade = (t: { tradeId: string; timestamp: Date }): GatewayTradeKey | null => {
  const m = ID.exec(t.tradeId);
  const tsMs = t.timestamp instanceof Date ? t.timestamp.getTime() : Number.NaN;
  return m && Number.isSafeInteger(tsMs) && tsMs >= 0 ? { id: t.tradeId, seq: BigInt(m[1]), tsMs } : null;
};

type Sortable = { tsMs: number; seq: bigint; fill: number | null; id: string };

const compare = (a: Sortable, b: Sortable): number => {
  if (a.tsMs !== b.tsMs) return a.tsMs < b.tsMs ? -1 : 1;
  if (a.seq !== b.seq) return a.seq < b.seq ? -1 : 1;
  if (a.fill !== null && b.fill !== null && a.fill !== b.fill) return a.fill - b.fill;
  if ((a.fill === null) !== (b.fill === null)) return a.fill === null ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

// `rejected` counts gateway rows whose id or time could not be read; they are left out, never shown
// with a made-up time.
export const mergeTrades = <G>(
  gateway: G[],
  indexed: IndexedTrade[],
  keyOf: (g: G) => GatewayTradeKey | null,
  proof: { revocationsChecked: boolean; verifiedWindows?: ReadonlyMap<string, VerifiedOutcomeWindow> }
): { rows: MergedTrade<G>[]; rejected: number } => {
  const byId = new Map<string, MergedTrade<G> & { sort: Sortable }>();
  let rejected = 0;
  for (const g of gateway) {
    const key = keyOf(g);
    if (key === null) {
      rejected += 1;
      continue;
    }
    byId.set(key.id, { source: "gateway", id: key.id, tsMs: key.tsMs, trade: g, sort: { ...key, fill: null } });
  }
  for (const t of indexed) {
    // A revoked snapshot's row is still the indexer's row (the gateway's copy is no better), but it
    // is never marked proven.
    const proven = proof.revocationsChecked && !t.revoked && proof.verifiedWindows?.get(t.snapshotId)?.matchesTrade(t) === true;
    byId.set(t.id, { source: "indexer", id: t.id, tsMs: t.tsMs, trade: t, proven, sort: { id: t.id, tsMs: t.tsMs, seq: BigInt(t.seq), fill: t.fill } });
  }
  const rows = [...byId.values()]
    .sort((a, b) => compare(a.sort, b.sort))
    .map(({ sort: _sort, ...row }) => row as MergedTrade<G>);
  return { rows, rejected };
};
