// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readWaitingTrades, WAITING_TRADES_TIMEOUT_MS } from "./waitingTrades";
import { VenueError } from "@/venue/errors";

// GET /orders and OrderView from gateway/mod.rs and gateway/api.rs.
const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const terms = { venueId: "native_local:7", lot: 1000000000n, tick: 1n, baseDecimals: 12, quoteDecimals: 6, minNotional: 1n, enabled: true };
const order = (id: number, side = "buy", market = terms.venueId) => ({
  order_id: id, market, side, price: "1500", remaining_lots: "3", reserved: side === "buy" ? "4500" : "3000000000",
  client_id: `0x${"00".repeat(16)}`, expires_at_ms: null,
});
const page = (orders = [order(13)], offset = 0, total = orders.length, limit = 500) => ({
  seq: 1000, main, nonce: 4, withdrawal_nonce: 1, total_orders: total, offset, limit, orders, history: [],
});
const setup = (body: unknown = page()) => ({ main, terms, read: vi.fn(async (_offset: number, _limit: number, _signal: AbortSignal): Promise<unknown> => body) });
afterEach(() => vi.useRealTimers());

describe("waiting-trade state, without history or floating-point amounts", () => {
  it("uses remaining lots and reserved funds from live state, newest first, for this pair only", async () => {
    const input = setup(page([order(13), order(14, "sell"), order(15, "buy", "native_local:8")]));
    const result = await readWaitingTrades(input);
    expect(result).toMatchObject({ seq: 1000, complete: true, rows: [
      { id: 14, side: "sell", price: "1.5", remaining: "0.003", held: "0.003" },
      { id: 13, side: "buy", price: "1.5", remaining: "0.003", held: "0.0045" },
    ] });
    expect(input.read).toHaveBeenCalledWith(0, 500, expect.any(AbortSignal));
    expect(JSON.stringify(result)).not.toContain("client_id");
  });
  it("only calls the list empty after a checked complete response", async () => {
    expect(await readWaitingTrades(setup(page([])))).toMatchObject({ complete: true, rows: [] });
    expect(await readWaitingTrades(setup(page([order(13, "buy", "native_local:8")])))).toMatchObject({ complete: true, rows: [] });
  });
  it("walks operator-sized pages at the same state sequence", async () => {
    const input = setup();
    input.read.mockResolvedValueOnce(page([order(13)], 0, 2, 1)).mockResolvedValueOnce(page([order(14)], 1, 2, 1));
    expect((await readWaitingTrades(input)).rows.map(r => r.id)).toEqual([14, 13]);
    expect(input.read).toHaveBeenNthCalledWith(2, 1, 499, expect.any(AbortSignal));
  });
  it.each(["sequence", "total"])("rejects changed %s between pages instead of combining different lists", async (kind) => {
    const input = setup();
    const next = page([order(14)], 1, 2, 1);
    if (kind === "sequence") next.seq++;
    else next.total_orders++;
    input.read.mockResolvedValueOnce(page([order(13)], 0, 2, 1)).mockResolvedValueOnce(next);
    await expect(readWaitingTrades(input)).rejects.toMatchObject({ reason: "changed" });
  });
  it("stops at 500 rows and marks the sample partial, including an empty pair filter", async () => {
    const input = setup(page(Array.from({ length: 500 }, (_, i) => order(i + 1, "buy", "native_local:8")), 0, 501));
    expect(await readWaitingTrades(input)).toMatchObject({ complete: false, rows: [] });
    expect(input.read).toHaveBeenCalledTimes(1);
  });
  it("bounds paging requests when an operator serves one row at a time", async () => {
    const input = setup(); input.read.mockImplementation(async (offset) => page([order(offset + 1)], offset, 11, 1));
    const result = await readWaitingTrades(input);
    expect(result.complete).toBe(false); expect(result.rows.map(r => r.id)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(input.read).toHaveBeenCalledTimes(10);
  });
  it.each(["wallet", "offset", "zero limit", "too many", "short page", "duplicate", "future id", "zero price", "zero remaining", "malformed"])("refuses %s without making an empty-list claim", async (kind) => {
    const body = page();
    if (kind === "wallet") body.main = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUQYh7M6P7ht12aXkw";
    if (kind === "offset") body.offset = 1;
    if (kind === "zero limit") body.limit = 0;
    if (kind === "too many") body.orders = [order(13), order(14)];
    if (kind === "short page") body.total_orders = 2;
    if (kind === "duplicate") { body.orders = [order(13), order(13)]; body.total_orders = 2; }
    if (kind === "future id") body.seq = 12;
    if (kind === "zero price") body.orders[0].price = "0";
    if (kind === "zero remaining") body.orders[0].remaining_lots = "0";
    await expect(readWaitingTrades(setup(kind === "malformed" ? {} : body))).rejects.toMatchObject({ reason: "failed" });
  });
  it("retains tiny prices and exact large remaining amounts", async () => {
    const body = page(); body.orders[0].remaining_lots = "9007199254740993";
    expect((await readWaitingTrades(setup(body))).rows[0].remaining).toBe("9007199254740.993");
    const input = setup(); input.terms = { ...terms, lot: 10n ** 38n, baseDecimals: 0, quoteDecimals: 38 };
    expect((await readWaitingTrades(input)).rows[0].price).toBe(`0.${"0".repeat(72)}15`);
  });
  it.each([["locked", "locked"], ["scope_expired", "access"], ["unregistered_proxy", "access"], ["rate_limited", "busy"], ["network", "failed"]] as const)("maps %s to a useful %s read state", async (kind, reason) => {
    const input = setup(); input.read.mockRejectedValue(new VenueError({ kind, status: kind === "rate_limited" ? 429 : undefined, message: "private diagnostics" }));
    await expect(readWaitingTrades(input)).rejects.toMatchObject({ reason });
  });
  it("bounds the whole read, including authentication, and stops paging after cancellation", async () => {
    vi.useFakeTimers(); let finish!: (body: unknown) => void;
    const input = setup(); input.read.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const result = readWaitingTrades(input); const failure = expect(result).rejects.toMatchObject({ reason: "failed" });
    await vi.advanceTimersByTimeAsync(WAITING_TRADES_TIMEOUT_MS); await failure;
    expect(input.read.mock.calls[0][2].aborted).toBe(true);
    finish(page([order(13)], 0, 2, 1)); await Promise.resolve(); expect(input.read).toHaveBeenCalledTimes(1);
    const stop = new AbortController(); stop.abort();
    await expect(readWaitingTrades(input, stop.signal)).rejects.toThrow(); expect(input.read).toHaveBeenCalledTimes(1);
  });
  it("cancels an active read even when the transport ignores abort", async () => {
    const input = setup(); let finish!: (reply: unknown) => void;
    input.read.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const stop = new AbortController(); const request = readWaitingTrades(input, stop.signal);
    const rejected = expect(request).rejects.toThrow(); stop.abort(); await rejected;
    expect(input.read.mock.calls[0][2].aborted).toBe(true);
    finish(page([order(13)], 0, 2, 1)); await Promise.resolve(); expect(input.read).toHaveBeenCalledTimes(1);
  });
});

const entry = { order_id: 13, ts_ms: 100, market: terms.venueId, side: "buy", price: "1500",
  qty: "9007199254740993000000000", tif: "gtc", post_only: false, outcome: "resting",
  filled_lots: "1", client_id: order(13).client_id };

it("matches the original base amount across pages and derives fills from live remaining lots exactly", async () => {
  const input = setup();
  input.read.mockResolvedValueOnce(page([order(13)], 0, 2, 1))
    .mockResolvedValueOnce({ ...page([order(14)], 1, 2, 1), history: [entry] });
  expect((await readWaitingTrades(input)).rows[1]).toMatchObject({
    progress: { original: "9007199254740.993", filled: "9007199254740.99" }, remaining: "0.003", held: "0.0045",
  });
});
it("shows a known zero fill and accepts consistent history repeated across pages", async () => {
  const history = [{ ...entry, qty: "3000000000", filled_lots: "0" }];
  const input = setup();
  input.read.mockResolvedValueOnce({ ...page([order(13)], 0, 2, 1), history })
    .mockResolvedValueOnce({ ...page([order(14)], 1, 2, 1), history });
  expect((await readWaitingTrades(input)).rows[1]).toMatchObject({ progress: { original: "0.003", filled: "0" } });
});
it.each([[], [{ ...entry, order_id: 14 }], [{ ...entry, market: "native_local:8" }],
  [{ ...entry, side: "sell" }], [{ ...entry, price: "1501" }], [{ ...entry, client_id: order(13).client_id.replace(/00$/, "ab") }],
  [{ ...entry, outcome: "closed" }], [{ ...entry, qty: "2999999999" }], [{ ...entry, qty: "4000000001" }],
  [{ ...entry, qty: "3000000000" }], [entry, { ...entry, qty: "9000000000" }, entry]].map(history => ({ history })))(
  "preserves live values when placement evidence is absent or inconsistent: $history", async ({ history }) => {
    expect((await readWaitingTrades(setup({ ...page(), history }))).rows[0]).toMatchObject({
      progress: null, remaining: "0.003", held: "0.0045",
    });
  });
