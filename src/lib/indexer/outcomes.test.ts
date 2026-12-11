// @vitest-environment node
import { hexToU8a, u8aToHex } from "@polkadot/util";
import { blake2AsHex, decodeAddress } from "@polkadot/util-crypto";
import { describe, expect, it } from "vitest";

import vector from "@/venue/fixtures/outcomes-vectors.json";
import { compact, concat, u64, u128 } from "@/venue/scale";
import { fromWireTrade, mergeTrades } from "./merge";
import { projectOrders } from "./orderEvidence";
import { verifyOutcomes } from "./outcomes";
import type { IndexedOrder, IndexedTrade } from "./types";

const anchor = { snapshotId: "47", blockNumber: "300", outcomesRoot: vector.outcomes_root, governance: false };
const file = hexToU8a(vector.outcomes_scale);
const key = (ss58: string) => u8aToHex(decodeAddress(ss58));
const single = (record: Uint8Array) => verifyOutcomes(concat(compact(1), record), { ...anchor, outcomesRoot: blake2AsHex(record) });
const bytesOf = (index: number) => hexToU8a(vector.records[index].scale);
const zero = "0x" + "00".repeat(32);

describe("the venue's signed outcomes file", () => {
  it("replays every record of the pinned vector in order, in exact units and account keys", () => {
    const expected = vector.records.map(({ record }) => Object.fromEntries(Object.entries(record).map(([k, v]) => {
      if (["main", "maker", "taker"].includes(k)) return [k, key(String(v))];
      return [k, typeof v === "number" ? String(v) : v];
    })));
    // The archive response may be a view into a larger buffer.
    const view = concat(Uint8Array.of(7), file).subarray(1);
    expect(verifyOutcomes(view, anchor).records).toEqual(expected);
  });

  it("accepts an empty operator window only at the zero root and refuses governance recovery", () => {
    const empty = Uint8Array.of(0);
    expect(verifyOutcomes(empty, { ...anchor, outcomesRoot: zero }).records).toEqual([]);
    expect(() => verifyOutcomes(empty, anchor)).toThrow(/root/i);
    expect(() => verifyOutcomes(empty, { ...anchor, governance: true, outcomesRoot: zero })).toThrow(/governance/i);
  });

  it("refuses substituted bytes, reordered records, short files, extra bytes and noncanonical counts", () => {
    const records = vector.records.map(({ scale }) => hexToU8a(scale));
    [records[1], records[0]] = [records[0], records[1]];
    const changed = file.slice();
    changed[1] ^= 1;
    for (const other of [changed, concat(compact(records.length), ...records)]) {
      expect(() => verifyOutcomes(other, anchor)).toThrow(/root/i);
    }
    expect(() => verifyOutcomes(file.subarray(0, -1), anchor)).toThrow(RangeError);
    expect(() => verifyOutcomes(concat(file, Uint8Array.of(0)), anchor)).toThrow(/left over/);
    expect(() => verifyOutcomes(concat(Uint8Array.of(97, 0), file.subarray(1)), anchor)).toThrow(/shortest/);
  });

  it.each([
    [0, 16], [0, 49], [0, 67], [0, 68], [0, 69], [0, 70], [0, 71], [0, 104],
    [4, 25], [18, 49], [18, 50],
  ])("rejects unknown SCALE tags even at the matching root (record %i, byte %i)", (index, offset) => {
    const record = bytesOf(index);
    record[offset] = 255;
    expect(() => single(record)).toThrow();
  });

  it("preserves high u64 and u128 values and decodes all limit flags", () => {
    const record = bytesOf(0);
    record.set(u64(2n ** 64n - 1n), 0);
    record[69] = 2;
    record[70] = 1;
    record.set(u128(2n ** 128n - 1n), 72);
    expect(single(record).records[0]).toMatchObject({
      seq: "18446744073709551615", price: "340282366920938463463374607431768211455", order_type: "limit_fok_post_only",
    });
  });
});

const trade: IndexedTrade = {
  id: "21:20:21", seq: "21", fill: 0, snapshotId: "47", blockNumber: "300", tsMs: 1700000021000,
  market: "native_local:1", price: "250", lots: "4", quoteAmount: "1000", makerOrder: "20", takerOrder: "21",
  makerSide: "sell", makerFee: "1", takerFee: "1",
  maker: key(vector.records[3].record.maker!), taker: key(vector.records[3].record.taker!), revoked: false,
};

const closedOrder: IndexedOrder = {
  id: "21", snapshotId: "47", account: trade.taker, market: "native_local:1",
  side: "buy", type: "limit", price: "250", lots: "4", filledLots: "4",
  outcome: "filled", reason: null, tsMs: 1700000021000, revoked: false,
};

it("rebuilds the wallet's signed orders from the file without an indexed order to check", () => {
  const window = verifyOutcomes(file, anchor);
  const time = closedOrder.tsMs;
  const rows = window.walletOrders(trade.taker, time, time);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ id: "21", account: trade.taker, side: "buy", market: trade.market,
    price: "250", lots: "4", filledLots: "4", outcome: "filled", tsMs: time });
  expect(window.walletOrders(trade.taker, time - 1, time - 1)).toEqual([]);
  expect(window.walletOrders("0x" + "ff".repeat(32), time, time)).toEqual([]);
});

it("does not attribute a close or a refused cancel to a wallet without signed order ownership", () => {
  const time = closedOrder.tsMs;
  const close = single(bytesOf(4));
  const cancelRefusal = single(bytesOf(19));
  expect(close.walletOrders(trade.taker, time, time)).toEqual([]);
  expect(close.walletOrders(trade.maker, time, time)).toEqual([]);
  expect(cancelRefusal.walletOrders(key(vector.records[19].record.main!), 0, time + 100000)).toEqual([]);
});

it("links signed earlier acceptance to a later close without filling gaps in the traded size", () => {
  const earlyBytes = bytesOf(2);
  const earlier = verifyOutcomes(concat(compact(1), earlyBytes), { ...anchor, snapshotId: "44", blockNumber: "290", outcomesRoot: blake2AsHex(earlyBytes) });
  const laterBytes = bytesOf(4);
  const time = closedOrder.tsMs;
  const later = single(laterBytes);
  expect(later.walletOrders(trade.taker, time, time, earlier)).toMatchObject([{
    id: "21", lots: "4", filledLots: "4", outcome: "filled", termsSnapshotId: "44", snapshotId: "47",
  }]);
  expect(later.walletOrders(trade.maker, time, time, earlier)).toEqual([]);
  laterBytes[25] = 1; // Cancelled gives no lifetime fill count.
  const cancelled = single(laterBytes);
  expect(cancelled.walletOrders(trade.taker, time, time, earlier)).toMatchObject([{
    lots: "4", filledLots: null, outcome: "cancelled", reason: "Cancelled",
  }]);
  const future = verifyOutcomes(concat(compact(1), earlyBytes), { ...anchor, snapshotId: "48", outcomesRoot: blake2AsHex(earlyBytes) });
  expect(later.walletOrders(trade.taker, time, time, future)).toEqual([]);
});

it("keeps refused order details unknown and preserves signed fill ownership without original terms", () => {
  const refused = single(bytesOf(18));
  const owner = key(vector.records[18].record.main!);
  expect(refused.walletOrders(owner, 0, 1800000000000)).toMatchObject([{
    id: "28", account: owner, type: null, market: null, lots: null, side: null, price: null,
    reason: "QtyNotOnLot", outcome: "rejected", filledLots: "0", termsSnapshotId: null,
  }]);
  const partial = single(bytesOf(3));
  for (const [id, owner, side] of [["20", trade.maker, "sell"], ["21", trade.taker, "buy"]]) {
    expect(partial.walletOrders(owner, 0, 1800000000000)).toMatchObject([{
      id, account: owner, side, market: trade.market, lots: null, filledLots: null, outcome: null, termsSnapshotId: null,
    }]);
  }
});

it("rejects later fills and resting sizes contradicted by the earlier signed executions", () => {
  const accepted = bytesOf(0), resting = bytesOf(1), fill = bytesOf(3);
  const hash = (bytes: Uint8Array) => hexToU8a(blake2AsHex(bytes));
  const root = blake2AsHex(concat(hash(concat(hash(accepted), hash(resting))), hash(concat(hash(fill), hash(fill)))));
  const earlier = verifyOutcomes(concat(compact(3), accepted, resting, fill), { ...anchor, snapshotId: "46", blockNumber: "299", outcomesRoot: root });
  // The same signed execution cannot be counted a second time via another snapshot ID.
  expect(single(fill).walletOrders(trade.maker, 0, 1800000000000, earlier)).toEqual([]);
  const cancelled = bytesOf(6);
  cancelled[25] = 1;
  const [partial] = single(cancelled).walletOrders(trade.maker, 0, 1800000000000, earlier);
  expect(partial.filledLots).toBeNull();
  expect(partial.knownFilledLots).toBe("4");
  const later = bytesOf(1);
  // The maker already traded four of ten lots in the earlier window.
  // A later resting effect cannot increase its remaining size from six to nine.
  later.set(u128(9n), 25);
  later.set(u64(30n), 0); later.set(u64(1700000030000n), 8);
  expect(single(later).walletOrders(trade.maker, 0, 1800000000000, earlier)).toEqual([]);
  const laterFill = bytesOf(3); laterFill.set(u64(30n), 0); laterFill.set(u64(1700000030000n), 8);
  laterFill.set(u128(7n), 51);
  expect(single(laterFill).walletOrders(trade.maker, 0, 1800000000000, earlier)).toEqual([]);
});

it("totals exact signed receipts by order for the taker buy and both executions of the maker sell", () => {
  const window = verifyOutcomes(file, anchor);
  const maker: IndexedOrder = { ...closedOrder, id: "20", account: trade.maker, side: "sell", lots: "10",
    filledLots: "10", tsMs: 1700000022000 };
  expect(window.orderReceipt(closedOrder)).toEqual({ coin: "native", fee: "1", gross: "400", net: "399" });
  expect(window.orderReceipt(maker)).toEqual({ coin: "local:1", fee: "2", gross: "2500", net: "2498" });
});

it("withholds a signed order receipt for partial executions or conflicting terms", () => {
  expect(single(bytesOf(3)).orderReceipt(closedOrder)).toBeNull();
  const window = verifyOutcomes(file, anchor);
  expect(window.orderReceipt({ ...closedOrder, lots: "5" })).toBeNull();
  expect(window.orderReceipt({ ...closedOrder, revoked: true })).toBeNull();
});

const signedRecords = verifyOutcomes(file, anchor).records;
const projection = (positions: number[], id: string) =>
  projectOrders(positions.map(i => signedRecords[i]), id, "300");
const makerRows = (current: ReturnType<typeof projectOrders>, earlier?: ReturnType<typeof projectOrders>) =>
  current.walletOrders(trade.maker, 0, 1800000000000, earlier);

it("combines exact receipt amounts across two signed order files only when every traded lot is accounted for", () => {
  const earlier = projection([0, 1, 3], "46");
  const later = projection([6, 7], "47");
  const receipt = { coin: "local:1", fee: "2", gross: "2500", net: "2498" };
  expect(makerRows(later, earlier)[0].receipt).toEqual(receipt);
  expect(makerRows(later, projection([0, 1], "46"))[0].receipt).toBeNull();
  expect(makerRows(later)[0].receipt).toBeNull();
  expect(makerRows(projection([0, 1], "47"))[0].receipt).toEqual({ coin: "local:1", fee: "0", gross: "0", net: "0" });
  expect(makerRows(projection([0], "47"))[0].receipt).toBeNull();
});

it("keeps each side's fee and exact units when one wallet owns both sides", () => {
  const fill = signedRecords[3];
  const accepted = signedRecords[2];
  if (fill.outcome !== "filled" || accepted.outcome !== "accepted") throw new Error("fixture");
  const records = [...signedRecords];
  records[2] = { ...accepted, main: trade.maker };
  records[3] = { ...fill, taker: trade.maker, base_amount: "9007199254741999", maker_fee: "16", taker_fee: "3" };
  const rows = makerRows(projectOrders(records, "47", "300"));
  expect(rows.find(row => row.id === "21")?.receipt).toEqual({ coin: "native", fee: "3", gross: "9007199254741999", net: "9007199254741996" });
  expect(rows.find(row => row.id === "20")?.receipt).toEqual({ coin: "local:1", fee: "17", gross: "2500", net: "2483" });
});

it("withholds the receipt if a single fill charged more than it paid or had no lots", () => {
  const fill = signedRecords[3];
  if (fill.outcome !== "filled") throw new Error("fixture");
  for (const change of [{ maker_fee: "1001" }, { lots: "0" }, { base_amount: "0" }, { quote_amount: "0" }]) {
    const earlier = projectOrders([signedRecords[0], signedRecords[1], { ...fill, ...change }], "46", "300");
    const later = projection([6, 7], "47");
    expect(makerRows(later, earlier)[0]?.receipt ?? null).toBeNull();
    const together = projectOrders([signedRecords[0], signedRecords[1], { ...fill, ...change }], "47", "300");
    expect(makerRows(together)[0]?.receipt ?? null).toBeNull();
  }
});

it("checks an indexed order against its acceptance, executions and final outcome in one signed file", () => {
  const window = verifyOutcomes(file, anchor);
  expect(window.orderEvidence(closedOrder)).toBe("matched");
  for (const change of [{ account: trade.maker }, { price: "251" }, { lots: "5" }, { filledLots: "3" },
    { tsMs: 1700000021001 }, { snapshotId: "46" }, { outcome: "resting" as const }]) {
    expect(window.orderEvidence({ ...closedOrder, ...change })).toBe("mismatch");
  }
});

it("distinguishes an order updated without its acceptance in this window from an absent order", () => {
  // This single-record window has the close for order 21 without its original terms or owner.
  const closeOnly = single(bytesOf(4));
  expect(closeOnly.orderEvidence(closedOrder)).toBe("earlier-window");
  expect(closeOnly.orderEvidence({ ...closedOrder, id: "999" })).toBe("missing");
});

it("replays maker and taker fills, market remainders and later closures in the official window", () => {
  const window = verifyOutcomes(file, anchor);
  const orders: IndexedOrder[] = [
    { ...closedOrder, id: "20", account: trade.maker, side: "sell", lots: "10", filledLots: "10", tsMs: 1700000022000 },
    { ...closedOrder, id: "22", account: key(vector.records[5].record.main!), type: "market", price: null,
      lots: "8", filledLots: "6", outcome: "closed", reason: "Remainder", tsMs: 1700000022000 },
    { ...closedOrder, id: "23", account: trade.maker, side: "sell", price: "300", filledLots: "0",
      outcome: "closed", reason: "Expired", tsMs: 1700000025000 },
    { ...closedOrder, id: "26", price: "260", filledLots: "0", outcome: "cancelled", reason: "Cancelled", tsMs: 1700000028000 },
  ];
  for (const row of orders) {
    expect(window.orderEvidence(row), row.id).toBe("matched");
    for (const change of [{ side: row.side === "buy" ? "sell" as const : "buy" as const }, { market: "native_local:2" },
      { type: row.type === "market" ? "limit" as const : "market" as const }, { reason: "unsupported" }]) {
      expect(window.orderEvidence({ ...row, ...change }), row.id).toBe("mismatch");
    }
  }
});

it("distinguishes a refused order without its terms from a refused cancel request", () => {
  const window = verifyOutcomes(file, anchor);
  const rejected: IndexedOrder = { ...closedOrder, id: "28", account: key(vector.records[18].record.main!),
    outcome: "rejected", reason: "QtyNotOnLot", filledLots: "0", tsMs: 1700000029000 };
  expect(window.orderEvidence(rejected)).toBe("refused");
  expect(window.orderEvidence({ ...rejected, account: trade.maker })).toBe("mismatch");
  expect(window.orderEvidence({ ...rejected, reason: null })).toBe("mismatch");
  for (const id of ["29", "30"]) expect(window.orderEvidence({ ...rejected, id })).toBe("missing");
});

it("rejects facts contradicted by a cross-window close before sending the reader to an earlier file", () => {
  const window = single(bytesOf(4));
  expect(window.orderEvidence({ ...closedOrder, outcome: "cancelled" })).toBe("mismatch");
  expect(window.orderEvidence({ ...closedOrder, tsMs: closedOrder.tsMs + 1 })).toBe("mismatch");
  expect(window.orderEvidence({ ...closedOrder, reason: "Expired" })).toBe("mismatch");
});

it("uses the side, owner, market and minimum traded size known from a cross-window fill", () => {
  const window = single(bytesOf(3));
  expect(window.orderEvidence(closedOrder)).toBe("earlier-window");
  for (const change of [{ account: trade.maker }, { market: "other" }, { side: "sell" as const }, { filledLots: "3" }]) {
    expect(window.orderEvidence({ ...closedOrder, ...change })).toBe("mismatch");
  }
});

it("checks the quantity left by a signed resting update even if acceptance was earlier", () => {
  // The maker rested ten lots, then traded four in a later entry of this file.
  const resting = bytesOf(1), fill = bytesOf(3);
  const root = blake2AsHex(concat(hexToU8a(blake2AsHex(resting)), hexToU8a(blake2AsHex(fill))));
  const window = verifyOutcomes(concat(compact(2), resting, fill), { ...anchor, outcomesRoot: root });
  const row: IndexedOrder = { ...closedOrder, id: "20", account: trade.maker, side: "sell",
    lots: "12", filledLots: "6", outcome: "resting" };
  expect(window.orderEvidence(row)).toBe("earlier-window");
  expect(window.orderEvidence({ ...row, filledLots: "5" })).toBe("mismatch");
  expect(single(bytesOf(4)).orderEvidence({ ...closedOrder, filledLots: "2" })).toBe("mismatch");
});

it("checks a resting size and exact lot totals above the safe integer limit", () => {
  const accepted = bytesOf(0), resting = bytesOf(1), size = 9007199254740993n;
  accepted.set(u128(size), 88);
  resting.set(u128(size), 25);
  const makeWindow = () => verifyOutcomes(concat(compact(2), accepted, resting),
    { ...anchor, outcomesRoot: blake2AsHex(concat(hexToU8a(blake2AsHex(accepted)), hexToU8a(blake2AsHex(resting)))) });
  const row: IndexedOrder = { ...closedOrder, id: "20", account: trade.maker, side: "sell", lots: size.toString(),
    filledLots: "0", outcome: "resting", tsMs: 1700000020000 };
  const window = makeWindow();
  expect(window.orderEvidence(row)).toBe("matched");
  expect(window.orderEvidence({ ...row, lots: String(size - 1n) })).toBe("mismatch");
  resting.set(u128(size - 1n), 25);
  expect(makeWindow().orderEvidence(row)).toBe("mismatch");
});

it("reconstructs wallet fills from the verified file with exact amounts and inclusive date bounds", () => {
  const window = verifyOutcomes(file, anchor);
  const next = trade.tsMs + 1000;
  const { revoked, ...archived } = trade;
  const rebuilt = window.walletFills(trade.maker, trade.tsMs, next);
  expect(rebuilt).toHaveLength(2);
  expect(rebuilt).toEqual([
    { ...archived, baseAmount: "400" },
    { ...archived, id: "22:20:22", seq: "22", fill: 0, tsMs: next, takerOrder: "22",
      taker: key(vector.records[7].record.taker!), lots: "6", baseAmount: "600", quoteAmount: "1500" },
  ]);
  expect(window.walletFills(trade.taker, trade.tsMs, next)).toEqual([rebuilt[0]]);
  expect(window.walletFills(trade.maker, next, next)).toEqual([rebuilt[1]]);
  expect(window.walletFills("0x" + "ff".repeat(32), trade.tsMs, next)).toEqual([]);
});

it("returns the exact archived base amount only for the fully matched fill", () => {
  const record = bytesOf(3);
  const max = 2n ** 128n - 1n;
  record.set(u128(max), 67);
  const window = single(record);
  expect(window.matchingBaseAmount(trade)).toBe(max.toString());
  for (const [field, value] of Object.entries(trade)) {
    if (field === "revoked") continue;
    const changed = typeof value === "number" ? value + 1 : String(value) + "1";
    expect(window.matchingBaseAmount({ ...trade, [field]: changed }), field).toBeNull();
  }
});

describe("snapshot evidence in merged history", () => {
  const gateway = { seq: 21, maker_order_id: 20, taker_order_id: 21, ts_ms: trade.tsMs };
  it("deduplicates the live trade and proves the exact indexed row only while revocations are known", () => {
    const windows = new Map([["47", verifyOutcomes(file, anchor)]]);
    const merge = (row: IndexedTrade, revocationsChecked: boolean) =>
      mergeTrades([gateway], [row], fromWireTrade, { revocationsChecked, verifiedWindows: windows }).rows;
    expect(merge(trade, true)).toMatchObject([{ id: trade.id, source: "indexer", proven: true }]);
    expect(merge({ ...trade, price: "251" }, true)).toMatchObject([{ id: trade.id, proven: false }]);
    expect(merge(trade, false)).toMatchObject([{ id: trade.id, proven: false }]);
    expect(merge({ ...trade, revoked: true }, true)).toMatchObject([{ id: trade.id, proven: false, trade: { revoked: true } }]);
    expect(merge({ ...trade, snapshotId: "48" }, true)).toMatchObject([{ proven: false }]);
  });

  it("requires every indexed field to match the signed fill and its chain location", () => {
    const window = verifyOutcomes(file, anchor);
    expect(window.matchesTrade(trade)).toBe(true);
    for (const [field, value] of Object.entries(trade)) {
      if (field === "revoked") continue; // Checked at merge time.
      const different = typeof value === "number" ? value + 1 : String(value) + "1";
      expect(window.matchesTrade({ ...trade, [field]: different }), field).toBe(false);
    }
  });
});

it("counts fills within the same entry, including a second maker and an odd tree level", () => {
  const first = bytesOf(3);
  const second = first.slice();
  // The maker order id follows the 17-byte header, 18-byte market and four u128s.
  second.set(u64(19), 99);
  const records = [bytesOf(2), first, second];
  const [a, b, c] = records.map(record => hexToU8a(blake2AsHex(record)));
  const pair = (left: Uint8Array, right: Uint8Array) => hexToU8a(blake2AsHex(concat(left, right)));
  const root = u8aToHex(pair(pair(a, b), pair(c, c)));
  const window = verifyOutcomes(concat(compact(records.length), ...records), { ...anchor, outcomesRoot: root });
  expect(window.matchesTrade(trade)).toBe(true);
  expect(window.matchesTrade({ ...trade, id: "21:19:21", makerOrder: "19", fill: 1 })).toBe(true);
  expect(window.matchesTrade({ ...trade, id: "21:19:21", makerOrder: "19", fill: 0 })).toBe(false);
});

it("refuses conflicting positions for the same trade id in a verified file", () => {
  const fill = bytesOf(3);
  const leaf = hexToU8a(vector.records[3].leaf_hash);
  const root = blake2AsHex(concat(leaf, leaf));
  expect(() => verifyOutcomes(concat(compact(2), fill, fill), { ...anchor, outcomesRoot: root })).toThrow(/duplicate trade/i);
});


it("starts the fill index at zero again in the next log entry", () => {
  const window = verifyOutcomes(file, anchor);
  const next = vector.records[7].record;
  const row = {
    ...trade, id: "22:20:22", seq: "22", takerOrder: "22", tsMs: 1700000022000,
    lots: "6", quoteAmount: "1500", taker: key(next.taker!), fill: 0,
  };
  expect(window.matchesTrade(row)).toBe(true);
  expect(window.matchesTrade({ ...row, fill: 1 })).toBe(false);
});
