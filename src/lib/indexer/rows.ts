// Every row the indexer returns, checked at the boundary against docs/INDEXER.md section 2. A row
// that does not match is REFUSED with the field that failed, never coerced: a missing amount is not
// 0, a missing time is not now, an SS58 account where a hex key belongs is not a match. Import-free
// apart from the types.
import type {
  IndexedDeposit,
  IndexedOrder,
  IndexedTrade,
  IndexedWithdrawal,
  IndexerHealth,
  OrderOutcome,
  Side,
} from "./types";
import { tradeId } from "./tradeId";

export class RowProblem extends Error {
  constructor(readonly where: string, readonly what: string) {
    super(`${where} ${what}`);
  }
}

const bad = (where: string, what: string): never => {
  throw new RowProblem(where, what);
};

const object = (v: unknown, where: string): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : bad(where, "is not an object");

// BigInt fields arrive as JSON strings from the GraphQL service (PostGraphile serialises BigInt as
// text). Canonical decimal digits only: no sign, no leading zero, no exponent, no number type.
const DIGITS = /^(0|[1-9][0-9]*)$/;
const U128_MAX = (1n << 128n) - 1n;
const U64_MAX = (1n << 64n) - 1n;

const digits =
  (max: bigint) =>
  (v: unknown, where: string): string =>
    typeof v === "string" && DIGITS.test(v) && BigInt(v) <= max ? v : bad(where, "is not a whole number in digits");
const u64 = digits(U64_MAX);
const amount = digits(U128_MAX);

// Int fields arrive as JSON numbers.
const int = (v: unknown, where: string): number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : bad(where, "is not a whole number");

// tsMs is BigInt in the schema; a time in milliseconds is a safe integer.
const millis = (v: unknown, where: string): number => {
  const text = u64(v, where);
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : bad(where, "is not a time in milliseconds");
};

const text = (v: unknown, where: string): string =>
  typeof v === "string" && v !== "" ? v : bad(where, "is not text");
const flag = (v: unknown, where: string): boolean => (typeof v === "boolean" ? v : bad(where, "is not true or false"));
const nullableText = (v: unknown, where: string): string | null => (v === null || v === undefined ? null : text(v, where));

const oneOf =
  <T extends string>(...options: T[]) =>
  (v: unknown, where: string): T =>
    options.includes(v as T) ? (v as T) : bad(where, `is not one of ${options.join(", ")}`);
const side = oneOf<Side>("buy", "sell");

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const hex32 = (v: unknown, where: string): string =>
  typeof v === "string" && HEX32.test(v) ? v.toLowerCase() : bad(where, "is not a 32-byte hex key");
// "empty for bridge arrivals": null or "" is no hash; anything else must be one.
const optionalHash = (v: unknown, where: string): string | null =>
  v === null || v === undefined || v === "" ? null : hex32(v, where);

// The gateway's asset and market texts (api.md section 2), repeated here so this module does not
// import src/venue: `native` or `local:<id>`, and `<base>_<quote>`.
const ASSET_TEXT = "(native|local:(0|[1-9][0-9]{0,38}))";
const ASSET = new RegExp(`^${ASSET_TEXT}$`);
export const INDEXED_MARKET = new RegExp(`^${ASSET_TEXT}_${ASSET_TEXT}$`);
const asset = (v: unknown, where: string): string => (typeof v === "string" && ASSET.test(v) ? v : bad(where, "is not an asset"));
const market = (v: unknown, where: string): string =>
  typeof v === "string" && INDEXED_MARKET.test(v) ? v : bad(where, "is not a market id");

// SubQuery stores a Date as Postgres timestamp without time zone and writes it in UTC, so a
// reply usually carries no zone: such a value is read as UTC, never in the browser's local zone.
// A value that does carry a zone (Z or an offset) is read with it.
const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/;
const UNZONED = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?$/;
export const parseTransferTime = (v: unknown): { timestamp: string; timeMs: number } | null => {
  if (typeof v !== "string") return null;
  const text = ZONED.test(v) ? v : UNZONED.test(v) ? `${v.replace(" ", "T")}Z` : null;
  if (text === null) return null;
  // Date.parse rolls some impossible days forward. Check the written date before applying its offset.
  const date = text.slice(0, 10);
  const midnight = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return null;
  const timeMs = Date.parse(text);
  return Number.isFinite(timeMs) ? { timestamp: text, timeMs } : null;
};

export const readTrade = (v: unknown, where: string): IndexedTrade => {
  const o = object(v, where);
  const at = (k: string) => `${where}.${k}`;
  const row: IndexedTrade = {
    id: text(o.id, at("id")),
    seq: u64(o.seq, at("seq")),
    fill: int(o.fill, at("fill")),
    snapshotId: u64(o.snapshotId, at("snapshotId")),
    blockNumber: u64(o.blockNumber, at("blockNumber")),
    tsMs: millis(o.tsMs, at("tsMs")),
    market: market(o.market, at("market")),
    price: amount(o.price, at("price")),
    lots: amount(o.lots, at("lots")),
    quoteAmount: amount(o.quoteAmount, at("quoteAmount")),
    makerSide: side(o.makerSide, at("makerSide")),
    maker: hex32(o.maker, at("maker")),
    makerOrder: u64(o.makerOrder, at("makerOrder")),
    makerFee: amount(o.makerFee, at("makerFee")),
    taker: hex32(o.taker, at("taker")),
    takerOrder: u64(o.takerOrder, at("takerOrder")),
    takerFee: amount(o.takerFee, at("takerFee")),
    revoked: flag(o.revoked, at("revoked")),
  };
  // The id is the app's trade id; one that disagrees with its own fields would dedupe wrongly.
  if (row.id !== tradeId(row.seq, row.makerOrder, row.takerOrder)) bad(at("id"), "is not <seq>:<makerOrder>:<takerOrder>");
  return row;
};

export const readOrder = (v: unknown, where: string): IndexedOrder => {
  const o = object(v, where);
  const at = (k: string) => `${where}.${k}`;
  const type = oneOf("limit", "market")(o.type, at("type"));
  const price = o.price === null || o.price === undefined ? null : amount(o.price, at("price"));
  if (type === "limit" && price === null) bad(at("price"), "is missing for a limit order");
  if (type === "market" && price !== null) bad(at("price"), "must be absent for a market order");
  const row: IndexedOrder = {
    id: u64(o.id, at("id")),
    snapshotId: u64(o.snapshotId, at("snapshotId")),
    account: hex32(o.account, at("account")),
    market: market(o.market, at("market")),
    side: side(o.side, at("side")),
    type,
    price,
    lots: amount(o.lots, at("lots")),
    filledLots: amount(o.filledLots, at("filledLots")),
    // The venue's names are unconfirmed (formats.md section 10): the gateway's history says
    // resting, filled, closed, rejected; INDEXER.md adds cancelled. A name outside them is refused.
    outcome: oneOf<OrderOutcome>("resting", "filled", "cancelled", "closed", "rejected")(o.outcome, at("outcome")),
    // An empty reason is no reason.
    reason: o.reason === "" ? null : nullableText(o.reason, at("reason")),
    tsMs: millis(o.tsMs, at("tsMs")),
    revoked: flag(o.revoked, at("revoked")),
  };
  if (BigInt(row.filledLots) > BigInt(row.lots)) bad(at("filledLots"), "is more than lots");
  return row;
};

export const readDeposit = (v: unknown, where: string): IndexedDeposit => {
  const o = object(v, where);
  const at = (k: string) => `${where}.${k}`;
  const blockNumber = u64(o.blockNumber, at("blockNumber"));
  const id = text(o.id, at("id"));
  if (!new RegExp(`^${blockNumber}-(0|[1-9][0-9]*)$`).test(id)) bad(at("id"), "is not <blockNumber>-<eventIndex>");
  return {
    id,
    blockNumber,
    ...(parseTransferTime(o.timestamp) ?? bad(at("timestamp"), "is not a time")),
    extrinsicHash: optionalHash(o.extrinsicHash, at("extrinsicHash")),
    account: hex32(o.account, at("account")),
    asset: asset(o.asset, at("asset")),
    amount: amount(o.amount, at("amount")),
  };
};

export const readWithdrawal = (v: unknown, where: string): IndexedWithdrawal => {
  const o = object(v, where);
  const at = (k: string) => `${where}.${k}`;
  const snapshotId = u64(o.snapshotId, at("snapshotId"));
  const index = int(o.index, at("index"));
  const id = text(o.id, at("id"));
  if (id !== `${snapshotId}-${index}`) bad(at("id"), "is not <snapshotId>-<index>");
  return {
    id,
    snapshotId,
    index,
    blockNumber: u64(o.blockNumber, at("blockNumber")),
    ...(parseTransferTime(o.timestamp) ?? bad(at("timestamp"), "is not a time")),
    extrinsicHash: optionalHash(o.extrinsicHash, at("extrinsicHash")),
    account: hex32(o.account, at("account")),
    recipient: hex32(o.recipient, at("recipient")),
    asset: asset(o.asset, at("asset")),
    amount: amount(o.amount, at("amount")),
  };
};

// _metadata: heights are numbers in SubQuery's schema; accept a safe integer or digits.
const height = (v: unknown, where: string): string =>
  typeof v === "number" ? String(int(v, where)) : u64(v, where);

// SubQuery's _metadata.deployments is a JSON object from start height to deployment id. Its canonical
// text is the deployment fingerprint the cache keeps beside each list: when it changes, the indexer
// was rebuilt or redeployed and the list is read again from the start. Absent or null: not known.
const deploymentOf = (v: unknown, where: string): string | null => {
  if (v === null || v === undefined) return null;
  const value = typeof v === "string" ? (() => { try { return JSON.parse(v) as unknown; } catch { return bad(where, "is not JSON"); } })() : v;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return bad(where, "is not an object");
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.some(([, id]) => typeof id !== "string" || id === "")) bad(where, "has a deployment that is not text");
  return JSON.stringify(entries.sort(([a], [b]) => a.localeCompare(b)));
};

export const readHealth = (v: unknown, where: string): IndexerHealth => {
  const o = object(v, where);
  return {
    lastProcessedHeight: height(o.lastProcessedHeight, `${where}.lastProcessedHeight`),
    targetHeight: height(o.targetHeight, `${where}.targetHeight`),
    genesisHash: o.genesisHash === null || o.genesisHash === undefined ? null : hex32(o.genesisHash, `${where}.genesisHash`),
    deployment: deploymentOf(o.deployments, `${where}.deployments`),
  };
};
