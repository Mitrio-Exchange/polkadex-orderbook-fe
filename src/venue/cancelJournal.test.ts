// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCancelJournal, cancelObservation, leftTheBook, withBrowserCancelLock } from "./cancelJournal";
import type { AccountOrders } from "./wire";

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const other = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const values = new Map<string, string>();
const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); } } as Storage;
const journal = (venueId = 0, account = main, genesisHash = "0xchain") => makeCancelJournal({ genesisHash, venueId, main: account, storage });
const reply = { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] };
beforeEach(() => values.clear());

describe("saved stop requests", () => {
  it("keeps uncertainty across reload without storing a signature or key", () => {
    const a = journal().begin(13, 1000);
    expect(journal().read()).toEqual([a]);
    expect(a).toMatchObject({ orderId: 13, state: "pending", reply: null, acknowledged: false });
    expect(Object.keys(a).sort()).toEqual(["acknowledged", "createdAt", "id", "orderId", "reply", "state"].sort());
    expect(() => journal().begin(13, 1001)).toThrow();
    expect(journal().begin(14, 1001).orderId).toBe(14);
  });
  it("separates wallets, chains and venues, but does not depend on a device key or node", () => {
    journal().begin(13, 1000);
    expect(journal(1).read()).toEqual([]);
    expect(journal(0, other).read()).toEqual([]);
    expect(journal(0, main, "other-chain").read()).toEqual([]);
  });
  it("retains an exact receipt and prevents another stop even after acknowledgement", () => {
    const a = journal().begin(13, 1000);
    journal().finish(a.id, "stopped", reply);
    journal().acknowledge(a.id);
    expect(journal().read()[0]).toMatchObject({ state: "stopped", reply, acknowledged: true });
    expect(() => journal().begin(13, 1001)).toThrow();
  });
  it.each(["refused", "unsent"] as const)("allows fresh review after %s, rejecting late updates to the old attempt", state => {
    const a = journal().begin(13, 1000); journal().finish(a.id, state);
    const next = journal().begin(13, 1001);
    expect(next.id).not.toBe(a.id);
    expect(() => journal().finish(a.id, "stopped", reply)).toThrow();
    expect(journal().read()).toEqual([next]);
  });
  it("never clears an unknown request or accepts incomplete cancellation evidence", () => {
    const a = journal().begin(13, 1000);
    expect(() => journal().acknowledge(a.id)).toThrow();
    for (const wrong of [{ ...reply, outcome: [] }, { ...reply, outcome: [{ closed: 14, reason: "Cancelled" }] }, { ...reply, outcome: [{ closed: 13, reason: "Expired" }] }]) {
      expect(() => journal().finish(a.id, "stopped", wrong)).toThrow();
    }
    expect(journal().read()[0].state).toBe("pending");
  });
  it("fails closed on malformed saved data and storage errors", () => {
    const j = journal(); const a = j.begin(13, 1000);
    for (const text of ["broken", JSON.stringify({ version: 2, attempts: [] }), JSON.stringify({ version: 1, attempts: [a, a] }), JSON.stringify({ version: 1, attempts: [{ ...a, state: "stopped" }] })]) {
      values.set(j.key, text); expect(() => j.read()).toThrow(); expect(() => j.begin(14, 1001)).toThrow();
    }
    const broken = makeCancelJournal({ genesisHash: "chain", venueId: 0, main, storage: { ...storage, setItem: () => { throw Error("full"); } } });
    expect(() => broken.begin(13, 1000)).toThrow();
  });
  it("never evicts unknown requests at the storage bound, but can retire acknowledged results", () => {
    const j = journal();
    const first = j.begin(1, 1000); j.finish(first.id, "refused");
    for (let id = 2; id <= 100; id++) j.begin(id, 1000);
    expect(() => j.begin(101, 1000)).toThrow(); expect(j.read()).toHaveLength(100);
    j.acknowledge(first.id); j.begin(101, 1000);
    expect(j.read().map(a => a.orderId)).toEqual(Array.from({ length: 100 }, (_, i) => i + 2));
  });
  it("remembers after a reload that the trade was no longer waiting", () => {
    const a = journal().begin(13, 1000); journal().finish(a.id, "refused", null, "missing");
    expect(journal().read()[0]).toMatchObject({ state: "refused", reply: null, settled: "missing", acknowledged: false });
    expect(journal().begin(13, 1001).orderId).toBe(13);
  });
  it.each(["waiting", "ended"] as const)("settles a pending request that the exchange reports as %s, and allows a new stop", found => {
    const a = journal().begin(13, 1000); journal().begin(14, 1000);
    journal().settle(a.id, found);
    expect(journal().read()[0]).toMatchObject({ orderId: 13, state: "refused", reply: null, settled: found, acknowledged: true });
    expect(journal().read()[1]).toMatchObject({ orderId: 14, state: "pending" });
    expect(journal().begin(13, 1001).id).not.toBe(a.id);
  });
  it("settles a pending request only, and never replaces a receipt", () => {
    const a = journal().begin(13, 1000); journal().finish(a.id, "stopped", reply);
    expect(() => journal().settle(a.id, "waiting")).toThrow();
    expect(journal().read()[0]).toMatchObject({ state: "stopped", reply });
    expect(() => journal().settle("missing", "ended")).toThrow();
  });
  it("ties a settlement to a request that is not pending, and drops names it does not know", () => {
    const j = journal(); const a = j.begin(13, 1000);
    values.set(j.key, JSON.stringify({ version: 1, attempts: [{ ...a, settled: "ended" }] })); expect(() => j.read()).toThrow();
    // A reason from a later build, or one beside another state, is dropped. The list stays readable.
    for (const odd of [{ ...a, state: "refused", settled: "won" }, { ...a, state: "stopped", reply, settled: "waiting" },
      { ...a, state: "unsent", settled: "missing" }]) {
      values.set(j.key, JSON.stringify({ version: 1, attempts: [odd] })); expect(j.read()[0]).not.toHaveProperty("settled");
    }
  });
  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN])("rejects invalid order id %s before saving", id => {
    expect(() => journal().begin(id, 1000)).toThrow(); expect(journal().read()).toEqual([]);
  });
  it("requires an exclusive non-queued browser lock, including after reload", async () => {
    const action = vi.fn(async () => 7);
    const request = vi.fn(async (_key, _options, run) => run({ name: "stop" }));
    await expect(withBrowserCancelLock("wallet", action, { request } as never)).resolves.toBe(7);
    expect(request).toHaveBeenCalledWith("wallet", { mode: "exclusive", ifAvailable: true }, expect.any(Function));
    action.mockClear(); request.mockImplementation(async (_key, _options, run) => run(null));
    await expect(withBrowserCancelLock("wallet", action, { request } as never)).rejects.toThrow();
    await expect(withBrowserCancelLock("wallet", action, null as never)).rejects.toThrow();
    expect(action).not.toHaveBeenCalled();
  });
});

describe("bounded node observations never prove a stop request", () => {
  // GET /orders uses the backend RecordedOrder::view shape. Closed has no reason.
  const history = { order_id: 13, ts_ms: 100, market: "native_local:7", side: "sell" as const, price: "1000", qty: "6000000000", tif: "gtc" as const, post_only: false, outcome: "closed" as const, filled_lots: "2", client_id: `0x${"00".repeat(16)}` };
  const page = (): AccountOrders => ({ seq: 30, main, nonce: 4, withdrawal_nonce: 0, offset: 0, limit: 500, total_orders: 0, orders: [], history: [history] });
  it.each(["closed", "filled", "resting", "rejected"] as const)("reports %s without claiming this cancellation succeeded", outcome => {
    expect(cancelObservation(13, { ...page(), history: [{ ...history, outcome }] })).toBe(outcome === "resting" || outcome === "rejected" ? "unknown" : outcome);
  });
  it("keeps missing, duplicate and out-of-sequence history unknown", () => {
    expect(cancelObservation(13, { ...page(), history: [] })).toBe("unknown");
    expect(cancelObservation(13, { ...page(), history: [history, history] })).toBe("unknown");
    expect(cancelObservation(13, { ...page(), seq: 12 })).toBe("unknown");
    expect(cancelObservation(14, page())).toBe("unknown");
  });
  it("keeps an old placement on a partial page unresolved", () => {
    const otherOrder = { order_id: 12, market: history.market, side: history.side, price: "1000",
      remaining_lots: "2", reserved: "2000", client_id: history.client_id, expires_at_ms: null };
    expect(cancelObservation(13, { ...page(), total_orders: 2, limit: 1, orders: [otherOrder],
      history: [{ ...history, outcome: "resting" }] })).toBe("unknown");
  });
  it.each(["remaining_lots", "price"])("requires positive %s before reporting a live waiting order", field => {
    const row = { order_id: 13, market: history.market, side: history.side, price: "1000",
      remaining_lots: "2", reserved: "2000", client_id: history.client_id, expires_at_ms: null, [field]: "0" };
    expect(cancelObservation(13, { ...page(), orders: [row], total_orders: 1 })).toBe("unknown");
  });
  it("uses current resting state ahead of derived history", () => {
    const row = { order_id: 13, market: "native_local:7", side: "sell" as const, price: "1000", remaining_lots: "2", reserved: "2000", client_id: history.client_id, expires_at_ms: null };
    expect(cancelObservation(13, { ...page(), orders: [row], total_orders: 1 })).toBe("waiting");
    expect(cancelObservation(13, { ...page(), orders: [row, row], total_orders: 2 })).toBe("unknown");
  });
  it("knows that a trade is no longer waiting only from a page that covers its place", () => {
    const row = { order_id: 13, market: history.market, side: history.side, price: "1000",
      remaining_lots: "2", reserved: "2000", client_id: history.client_id, expires_at_ms: null };
    const others = { ...row, order_id: 12 };
    expect(leftTheBook(13, { ...page(), orders: [others], total_orders: 1 })).toBe(true);
    expect(leftTheBook(13, { ...page(), history: [] })).toBe(true);
    expect(leftTheBook(13, { ...page(), orders: [row], total_orders: 1 })).toBe(false);
    expect(leftTheBook(13, { ...page(), orders: [others], total_orders: 2 })).toBe(false);
    expect(leftTheBook(13, { ...page(), offset: 1 })).toBe(false);
    expect(leftTheBook(13, { ...page(), seq: 12 })).toBe(false);
    expect(leftTheBook(0, page())).toBe(false);
    // A later page covers the trade's place only when it starts before it and ends after it.
    const at = (order_id: number) => ({ ...row, order_id });
    const later = { ...page(), offset: 2, total_orders: 9 };
    expect(leftTheBook(13, { ...later, orders: [at(12), at(14)] })).toBe(true);
    expect(leftTheBook(13, { ...later, orders: [at(14), at(15)] })).toBe(false);
    expect(leftTheBook(13, { ...later, orders: [at(11), at(12)] })).toBe(false);
    expect(leftTheBook(13, { ...later, orders: [at(12), at(16), at(11), at(15)] })).toBe(false);
    expect(leftTheBook(13, { ...later, offset: 7, orders: [at(11), at(12)] })).toBe(true);
  });
});
