// The venue's formats.md sections 3 and 10. The caller supplies the operator
// snapshot's summary and acceptance block from the finalised chain.
import { u8aToHex } from "@polkadot/util";
import { blake2AsU8a } from "@polkadot/util-crypto";
import { readAsset } from "@/venue/codec";
import { merkleLevels } from "@/venue/exit";
import { reader, type Reader } from "@/venue/scale";
import { tradeId } from "./tradeId";
import { projectOrders, type OrderEvidence } from "./orderEvidence";
import type { IndexedOrder, IndexedTrade } from "./types";

type Snapshot = { snapshotId: string; blockNumber: string; outcomesRoot: string; governance: boolean };

const CLOSE = ["Filled", "Cancelled", "Remainder", "SelfTrade", "Expired"] as const;
const REJECT = [
  "BadSequence", "UnsupportedVersion", "IngressOutOfOrder", "BadSignature", "NotRegistered",
  "ProxyNotRegistered", "BadNonce", "UnknownMarket", "MarketDisabled", "VenueHalted",
  "ZeroPrice", "PriceNotOnTick", "ZeroQty", "QtyNotOnLot", "BelowMinNotional", "InsufficientFunds",
  "PostOnlyWouldCross", "FillOrKillUnfillable", "OrderNotFound", "NotOrderOwner", "AlreadyExpired",
  "ZeroAmount", "Overflow", "SnapshotMismatch", "SnapshotIdMismatch", "UnknownSnapshot",
  "FeeRateOutOfRange", "UnsupportedIngress", "ProxyExpired", "DailyNotionalExceeded", "OutOfScopeMarket",
  "OrderNotionalExceeded", "KindNotInVersion", "MissingClaimsRecord",
] as const;

const tag = <T>(r: Reader, variants: readonly T[]): T => {
  const index = Number(r.uint(1));
  if (index >= variants.length) throw new RangeError(`Unknown SCALE variant ${index}`);
  return variants[index];
};
const flag = (r: Reader) => tag(r, [false, true]);
const side = (r: Reader) => tag(r, ["buy", "sell"] as const);
const marketId = (r: Reader) => `${readAsset(r)}_${readAsset(r)}`;
const account = (r: Reader) => u8aToHex(r.take(32));
const digits = (r: Reader, width: 8 | 16) => r.uint(width).toString();

function readRecord(r: Reader) {
  const header = { seq: digits(r, 8), ts_ms: digits(r, 8) };
  const outcome = tag(r, ["accepted", "resting", "closed", "filled", "refused"] as const);
  switch (outcome) {
    case "accepted": {
      const main = account(r);
      const market = marketId(r);
      const direction = side(r);
      const kind = tag(r, ["limit", "market"] as const);
      const order_type = kind === "limit"
        ? `limit_${tag(r, ["gtc", "ioc", "fok"])}${flag(r) ? "_post_only" : ""}` : kind;
      const price = flag(r) ? { price: digits(r, 16) } : {};
      const lots = digits(r, 16);
      const expiry = flag(r) ? { expires_at_ms: digits(r, 8) } : {};
      return { ...header, outcome, main, market, side: direction, order_type, ...price, lots, ...expiry };
    }
    case "resting":
      return { ...header, outcome, order_id: digits(r, 8), remaining_lots: digits(r, 16) };
    case "closed":
      return { ...header, outcome, order_id: digits(r, 8), reason: tag(r, CLOSE) };
    case "filled":
      return {
        ...header, outcome, market: marketId(r), price: digits(r, 16), lots: digits(r, 16),
        base_amount: digits(r, 16), quote_amount: digits(r, 16), maker_order_id: digits(r, 8),
        taker_order_id: digits(r, 8), maker: account(r), taker: account(r), maker_side: side(r),
        maker_fee: digits(r, 16), taker_fee: digits(r, 16),
      };
    case "refused":
      return { ...header, outcome, main: account(r), request: tag(r, ["order", "cancel", "bulk_cancel"]), reason: tag(r, REJECT) };
  }
}

export type OutcomeRecord = ReturnType<typeof readRecord>;
export type ArchivedFill = Omit<IndexedTrade, "revoked"> & { baseAmount: string };
export type VerifiedOutcomeWindow = {
  orderEvidence: (row: IndexedOrder) => OrderEvidence;
  walletFills: (account: string, fromMs: number, throughMs: number) => ArchivedFill[];
  records: ReadonlyArray<Readonly<OutcomeRecord>>;
  matchingBaseAmount: (row: IndexedTrade) => string | null;
  matchesTrade: (row: IndexedTrade) => boolean;
};

// The projection includes every displayed indexer field except revocation,
// which is read independently at refresh time. A timestamp is a u64 in the
// file and stays exact even when it exceeds the indexer's supported UI range.
type FillEvidence = Omit<IndexedTrade, "revoked" | "tsMs"> & { tsMs: string };

export function verifyOutcomes(bytes: Uint8Array, snapshot: Snapshot): VerifiedOutcomeWindow {
  if (snapshot.governance) throw new Error("Governance recovery has no outcomes file");
  const r = reader(bytes);
  const count = r.compact();
  const records: OutcomeRecord[] = [];
  const leaves: Uint8Array[] = [];
  for (let i = 0; i < count; i++) {
    const start = r.position();
    records.push(readRecord(r));
    leaves.push(blake2AsU8a(bytes.subarray(start, r.position()), 256));
  }
  r.end();
  const levels = merkleLevels(leaves);
  const root = u8aToHex(levels[levels.length - 1][0] ?? new Uint8Array(32));
  if (root !== snapshot.outcomesRoot.toLowerCase()) throw new Error("Outcomes root differs from the chain");

  const fills = new Map<string, { indexed: FillEvidence; baseAmount: string }>();
  let lastSeq: string | undefined;
  let fill = 0;
  for (const record of records) {
    if (record.outcome !== "filled") continue;
    if (record.seq !== lastSeq) fill = 0;
    lastSeq = record.seq;
    const id = tradeId(record.seq, record.maker_order_id, record.taker_order_id);
    if (fills.has(id)) throw new Error(`Duplicate trade id ${id} in outcomes file`);
    const indexed: FillEvidence = {
      id, seq: record.seq, fill, snapshotId: snapshot.snapshotId, blockNumber: snapshot.blockNumber,
      tsMs: record.ts_ms, market: record.market, price: record.price, lots: record.lots, quoteAmount: record.quote_amount,
      makerOrder: record.maker_order_id, maker: record.maker, makerSide: record.maker_side, makerFee: record.maker_fee,
      takerOrder: record.taker_order_id, taker: record.taker, takerFee: record.taker_fee,
    };
    fills.set(id, { indexed, baseAmount: record.base_amount });
    fill++;
  }
  function matchingBaseAmount(row: IndexedTrade) {
    const entry = fills.get(row.id);
    if (!entry) return null;
    const { indexed, baseAmount } = entry;
    const matches = (Object.keys(indexed) as (keyof FillEvidence)[]).every(field =>
      indexed[field] === (field === "tsMs" ? String(row.tsMs) : row[field]));
    return matches ? baseAmount : null;
  }
  function walletFills(account: string, fromMs: number, throughMs: number) {
    const rows: ArchivedFill[] = [];
    for (const { indexed, baseAmount } of fills.values()) {
      if (indexed.maker !== account && indexed.taker !== account) continue;
      const tsMs = Number(indexed.tsMs);
      if (Number.isSafeInteger(tsMs) && tsMs >= fromMs && tsMs <= throughMs) {
        rows.push({ ...indexed, tsMs, baseAmount });
      }
    }
    return rows;
  }
  return { records, orderEvidence: projectOrders(records, snapshot.snapshotId), matchingBaseAmount, walletFills, matchesTrade: row => matchingBaseAmount(row) !== null };
}
