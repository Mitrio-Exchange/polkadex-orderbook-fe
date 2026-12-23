// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOrderJournal, matchOrderAttempt, orderReplyKnown, withBrowserOrderLock } from "./orderJournal";
import type { OrderBody } from "./signer";
import type { HistoryOrder, WriteReply } from "./wire";

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const proxy = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const body: OrderBody = { main, proxy, market: "native_local:7", side: "buy",
  order_type: { type: "limit", price: "1500", qty: "2000000000", tif: "ioc", post_only: false },
  client_id: `0x${"11".repeat(16)}`, nonce: 5, expires_at_ms: null, signature: `0x${"22".repeat(64)}` };
// Real shape: mitra-venue engine/venue-engine/src/journal/mod.rs RecordedOrder::view.
const history: HistoryOrder = { order_id: 31, ts_ms: 1790000000031, market: body.market, side: "buy",
  price: "1500", qty: "2000000000", tif: "ioc", post_only: false, outcome: "closed", filled_lots: "1", client_id: body.client_id };
const values = new Map<string, string>();
const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } } as Storage;
const journal = (chain = `0x${"55".repeat(32)}`, venueId = 0, account = main) => makeOrderJournal({ genesisHash: chain, venueId, main: account, storage });
beforeEach(() => values.clear());

describe("durable order requests", () => {
  it("restores the exact signed body as unresolved after a new instance opens", () => {
    const pending = journal().begin(body, 1000);
    expect(journal().read()).toEqual(pending);
    expect(pending).toMatchObject({ state: "pending", body, acknowledged: false });
    expect(journal().read()?.body.signature).toBe(body.signature);
  });
  it("refuses to overwrite an unresolved order, even with another market or key", () => {
    journal().begin(body, 1000);
    expect(() => journal().begin({ ...body, client_id: `0x${"33".repeat(16)}`, market: "native_local:8" }, 1001)).toThrow();
    expect(journal().read()?.body).toEqual(body);
  });
  it("keeps each chain, venue and main wallet separate", () => {
    journal().begin(body, 1000);
    expect(journal(`0x${"66".repeat(32)}`).read()).toBeNull();
    expect(journal(undefined, 1).read()).toBeNull();
    expect(journal(undefined, 0, proxy).read()).toBeNull();
  });
  it("treats corrupt saved data as an error, never as an empty journal", () => {
    journal().begin(body, 1000);
    const key = [...values.keys()][0];
    for (const corrupt of ["broken", JSON.stringify({ version: 2 }), JSON.stringify({ ...journal().read(), state: "answered", reply: null })]) {
      values.set(key, corrupt);
      expect(() => journal().read()).toThrow();
    }
  });
  it("does not acknowledge or erase an unresolved request", () => {
    journal().begin(body, 1000);
    expect(() => journal().acknowledge(body.client_id)).toThrow();
    expect(journal().read()?.state).toBe("pending");
  });
  it("keeps a matching history observation, without inventing a fill receipt", () => {
    journal().begin(body, 1000);
    journal().match(body.client_id, history);
    expect(journal().read()).toMatchObject({ state: "matched", match: history, reply: null, acknowledged: false });
    journal().acknowledge(body.client_id);
    expect(journal().read()?.acknowledged).toBe(true);
  });
  it.each(["0", "-1", "3", "1.0", 1, null])("blocks corrupt saved lot size %j", lot => {
    const a = journal().begin(body, 1000);
    values.set(journal().key, JSON.stringify({ ...a, lot }));
    expect(() => journal().read()).toThrow();
  });

  it.each([0n, -1n, 3n])("does not persist an unusable lot size %s before sending", lot => {
    expect(() => journal().begin(body, 1000, lot)).toThrow();
    expect(journal().read()).toBeNull();
  });

  it("requires an integral lot size even for a legacy full fill", () => {
    const full = { ...history, outcome: "filled" } as const;
    expect(matchOrderAttempt(body, [{ ...full, filled_lots: "3" }])).toBeNull();
    expect(matchOrderAttempt(body, [{ ...full, filled_lots: "2" }])).not.toBeNull();
    expect(matchOrderAttempt(body, [{ ...full, filled_lots: "0" }])).toBeNull();
  });

  it("rechecks saved lot bounds when recording a history match", () => {
    const a = journal().begin(body, 1000);
    values.set(journal().key, JSON.stringify({ ...a, lot: "1000000000" }));
    expect(() => journal().match(body.client_id, { ...history, outcome: "filled" })).toThrow();
    journal().match(body.client_id, { ...history, outcome: "filled", filled_lots: "2" });
    expect(journal().read()?.state).toBe("matched");
  });

  it("lets an inconsistent unread legacy match be checked again without reopening a dismissed one", () => {
    const a = journal().begin(body, 1000);
    const old = { ...a, state: "matched", match: { ...history, outcome: "resting" } };
    values.set(journal().key, JSON.stringify(old));
    expect(journal().read()).toMatchObject({ state: "pending", match: null, acknowledged: false });
    expect(() => journal().assertClear()).toThrow();
    values.set(journal().key, JSON.stringify({ ...old, acknowledged: true }));
    expect(journal().read()).toMatchObject({ state: "matched", acknowledged: true });
  });

  it("does not accept a late result for a different request", () => {
    journal().begin(body, 1000);
    expect(() => journal().match(`0x${"77".repeat(16)}`, history)).toThrow();
    expect(journal().read()?.state).toBe("pending");
  });
  it("reports storage failure before a request can be sent", () => {
    const broken = { ...storage, setItem: () => { throw new Error("full"); } };
    const j = makeOrderJournal({ genesisHash: "chain", venueId: 0, main, storage: broken });
    expect(() => j.begin(body, 1000)).toThrow();
  });
});

describe("bounded history is evidence, not a receipt lookup", () => {
  it("matches the reference AND all order terms", () => {
    expect(matchOrderAttempt(body, [history])).toEqual(history);
  });
  it.each([
    { client_id: `0x${"44".repeat(16)}` }, { price: "1501" }, { qty: "3000000000" },
    { market: "native_local:8" }, { side: "sell" }, { tif: "gtc" }, { post_only: true },
  ])("does not match changed terms: %j", (change) => {
    expect(matchOrderAttempt(body, [{ ...history, ...change } as HistoryOrder])).toBeNull();
  });
  it.each([
    ["ioc", false, "resting", "0"], ["fok", false, "resting", "0"],
    ["fok", false, "closed", "1"], ["gtc", true, "resting", "1"],
    ["gtc", true, "filled", "2"], ["gtc", true, "closed", "1"],
  ] as const)("rejects impossible entry outcomes for %s post-only %s %s %s", (tif, post_only, outcome, filled_lots) => {
    const order = { ...body, order_type: { type: "limit", qty: history.qty, price: "1500", tif, post_only } } as const;
    expect(matchOrderAttempt(order, [{ ...history, tif, post_only, outcome, filled_lots }])).toBeNull();
  });

  it("does not match a resting market order but allows a partial market close", () => {
    const order = { ...body, order_type: { type: "market", qty: history.qty } } as const;
    const row = { ...history, price: null, tif: null, post_only: null };
    expect(matchOrderAttempt(order, [row])).toEqual(row);
    expect(matchOrderAttempt(order, [{ ...row, outcome: "resting" }])).toBeNull();
  });

  it("keeps a legacy request pending if history claims a rejection traded", () => {
    journal().begin(body, 1000);
    expect(() => journal().match(body.client_id, { ...history, outcome: "rejected" })).toThrow();
    expect(journal().read()?.state).toBe("pending");
    journal().match(body.client_id, { ...history, outcome: "rejected", filled_lots: "0" });
    expect(journal().read()?.state).toBe("matched");
  });

  it("compares open order identity and expiry and allows later partial fills", () => {
    const order = { ...body, order_type: { type: "limit", qty: history.qty, price: "1500", tif: "gtc", post_only: false } } as const;
    const entry = { ...history, tif: "gtc", outcome: "resting", filled_lots: "0" } as const;
    const active = { ...entry, price: "1500", remaining_lots: "1", reserved: "1500", expires_at_ms: null };
    const match = (change: Partial<{ order_id: number; expires_at_ms: number }>) =>
      matchOrderAttempt(order, [entry], "1000000000", [{ ...active, ...change }]);
    expect(match({})).toEqual(entry);
    expect(match({ order_id: 32 })).toBeNull();
    expect(match({ expires_at_ms: 1790000000099 })).toBeNull();
    expect(matchOrderAttempt(order, [{ ...entry, outcome: "closed" }], "1000000000", [active])).toBeNull();
    expect(matchOrderAttempt(order, [entry], "1000000000", [])).toEqual(entry);
  });

  it("leaves missing and duplicate references unresolved", () => {
    expect(matchOrderAttempt(body, [])).toBeNull();
    expect(matchOrderAttempt(body, [history, { ...history, order_id: 32 }])).toBeNull();
    expect(matchOrderAttempt(body, [history, { ...history, order_id: 32, price: "9999" }])).toBeNull();
  });
});

describe("same-origin tab coordination", () => {
  it("takes an exclusive non-queued lock before running a submission", async () => {
    const action = vi.fn(async () => 7);
    const locks = { request: vi.fn(async (_name, _options, use) => use({ name: "order" })) };
    await expect(withBrowserOrderLock("wallet", action, locks as never)).resolves.toBe(7);
    expect(locks.request).toHaveBeenCalledWith("wallet", { mode: "exclusive", ifAvailable: true }, expect.any(Function));
    expect(action).toHaveBeenCalledOnce();
  });
  it("never runs a competing submission or silently falls back without a lock manager", async () => {
    const action = vi.fn();
    const locks = { request: vi.fn(async (_name, _options, use) => use(null)) };
    await expect(withBrowserOrderLock("wallet", action, locks as never)).rejects.toThrow();
    await expect(withBrowserOrderLock("wallet", action, null)).rejects.toThrow();
    expect(action).not.toHaveBeenCalled();
  });
});

describe("a complete order outcome", () => {
  const accepted = { accepted: 31, market: body.market, side: body.side, lots: "2" };
  const fill = { maker_order_id: 13, taker_order_id: 31, price: "1500", lots: "1", base_amount: "1000000000", quote_amount: "1500", maker_fee: "0", taker_fee: "0" };
  const closed = { closed: 31, reason: "Remainder" };
  const reply: WriteReply = { seq: 31, logged: true, rejected: null, outcome: [accepted, { filled: fill }, closed] };
  it("accepts a consistent partial IOC result and an explicit no-fill close", () => {
    expect(orderReplyKnown(reply, body, 1000000000n)).toBe(true);
    expect(orderReplyKnown({ ...reply, outcome: [accepted, closed] }, body, 1000000000n)).toBe(true);
  });
  it("requires an outcome after acceptance and refuses unknown effects", () => {
    expect(orderReplyKnown({ ...reply, outcome: [accepted] }, body, 1000000000n)).toBe(false);
    expect(orderReplyKnown({ ...reply, outcome: [...reply.outcome, { effect: "new" }] }, body, 1000000000n)).toBe(false);
  });
  it("does not turn an empty refusal field into a successful placement", () => {
    expect(orderReplyKnown({ seq: 31, logged: true, rejected: "", outcome: [] }, body, 1000000000n)).toBe(false);
  });
  it.each([
    { lots: "3", base_amount: "3000000000", quote_amount: "4500" },
    { taker_order_id: 32 }, { base_amount: "1" }, { quote_amount: "1" },
    { price: "1501", quote_amount: "1501" }, { taker_fee: "1000000001" },
  ])("keeps inconsistent or out-of-bounds fills unresolved: %j", (change) => {
    expect(orderReplyKnown({ ...reply, outcome: [accepted, { filled: { ...fill, ...change } }, closed] }, body, 1000000000n)).toBe(false);
  });
  it("does not count a repeated maker fill twice to complete an order", () => {
    const outcome = [accepted, { filled: fill }, { filled: fill }];
    expect(orderReplyKnown({ ...reply, outcome }, body, 1000000000n)).toBe(false);
    const other = { filled: { ...fill, maker_order_id: 14 } };
    expect(orderReplyKnown({ ...reply, outcome: [accepted, { filled: fill }, other] }, body, 1000000000n)).toBe(true);
  });

  it.each(["buy", "sell"] as const)("bounds the maker fee in the coin received opposite a %s", side => {
    const limit = BigInt(side === "buy" ? fill.quote_amount : fill.base_amount);
    const known = (fee: bigint) => orderReplyKnown({ ...reply, outcome: [
      { ...accepted, side }, { filled: { ...fill, maker_fee: fee.toString() } }, closed,
    ] }, { ...body, side }, 1000000000n);
    expect(known(limit)).toBe(true);
    expect(known(limit + 1n)).toBe(false);
  });

  it.each([0, Number.MAX_SAFE_INTEGER + 1])("requires a positive entry within safe bounds for a resting order %s", seq => {
    const resting = { ...reply, seq, outcome: [
      { ...accepted, accepted: seq }, { resting: seq, remaining_lots: "2" },
    ] };
    const order = { ...body, order_type: { type: "limit", qty: "2000000000", price: "1500", tif: "gtc", post_only: false } } as const;
    expect(orderReplyKnown(resting, order, 1000000000n)).toBe(false);
  });

  it("requires a positive entry number even without fills", () => {
    expect(orderReplyKnown({ ...reply, seq: 0, outcome: [
      { ...accepted, accepted: 0 }, { ...closed, closed: 0 },
    ] }, body, 1000000000n)).toBe(false);
  });

  it.each([
    ["Filled", "1", false], ["Filled", "2", true], ["Remainder", "2", false],
    ["SelfTrade", "1", true], ["Expired", "1", true], ["FutureReason", "1", false],
  ] as const)("checks the closing reason %s against %s filled lots", (reason, lots, expected) => {
    const execution = { ...fill, lots, base_amount: String(BigInt(lots) * 1000000000n), quote_amount: String(BigInt(lots) * 1500n) };
    const outcome = [accepted, { filled: execution }, { ...closed, reason }];
    expect(orderReplyKnown({ ...reply, outcome }, body, 1000000000n)).toBe(expected);
  });

  it.each([{ closed: 0, reason: "Filled" }, { closed: 32, reason: "Filled" },
    { resting: 13, remaining_lots: "1" }])("rejects impossible companion effects %j", effect => {
    const outcome = [accepted, { filled: fill }, closed, effect];
    expect(orderReplyKnown({ ...reply, outcome }, body, 1000000000n)).toBe(false);
  });

  it("keeps earlier maker closes separate from the new order", () => {
    const outcome = [accepted, { filled: fill }, { closed: 13, reason: "Filled" }, closed];
    expect(orderReplyKnown({ ...reply, outcome }, body, 1000000000n)).toBe(true);
  });

  it("accepts resting GTC quantities but never a resting IOC or partial FOK", () => {
    const resting = { ...reply, outcome: [accepted, { resting: 31, remaining_lots: "2" }] };
    expect(orderReplyKnown(resting, { ...body, order_type: { ...body.order_type, tif: "gtc" } as never }, 1000000000n)).toBe(true);
    expect(orderReplyKnown(resting, body, 1000000000n)).toBe(false);
    expect(orderReplyKnown(reply, { ...body, order_type: { ...body.order_type, tif: "fok" } as never }, 1000000000n)).toBe(false);
  });
});
