// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVenueRest } from "@/venue/rest";
import { readRecentPrices, RECENT_PRICES_TIMEOUT_MS } from "./recentPrices";

// TradeView fields from gateway/api.rs and the existing REST contract fixture.
const trade = {
  seq: 19, ts_ms: 1759159000000, market: "native_local:7", price: "1000", lots: "2",
  base_amount: "2000000000", quote_amount: "2000", maker_order_id: 13, taker_order_id: 19,
  maker_side: "sell", maker: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY",
  taker: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", maker_fee: "2", taker_fee: "4000000",
};
const terms = { venueId: trade.market, lot: 1000000000n, tick: 1n, baseDecimals: 12, quoteDecimals: 6, enabled: true, minNotional: 1n };
const reply = (trades = [trade]) => ({ seq: 26, market: trade.market, trades });
const setup = (body: unknown = reply(), status = 200) => {
  const send = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
  return { send, rest: createVenueRest({ baseUrl: "https://venue.test", fetch: send }) };
};
afterEach(() => vi.useRealTimers());

describe("bounded public price history from the gateway TradeView", () => {
  it("uses the selected node without a token or cache, and keeps all fills at one sequence/time", async () => {
    const { rest, send } = setup(reply([trade, { ...trade, maker_order_id: 14, price: "1001" }]));
    const result = await readRecentPrices(rest, terms);
    expect(result).toMatchObject({ seq: 26, points: [
      { at: trade.ts_ms, units: "1000", price: "1" }, { at: trade.ts_ms, units: "1001", price: "1.001" },
    ] });
    expect(send).toHaveBeenCalledWith("https://venue.test/v1/markets/native_local:7/trades?limit=500",
      expect.objectContaining({ method: "GET", headers: {}, cache: "no-store", signal: expect.any(AbortSignal) }));
    expect(JSON.stringify(result)).not.toContain(trade.maker);
  });
  it("keeps node-limited empty and short windows without claiming complete history", async () => {
    expect((await readRecentPrices(setup(reply([])).rest, terms)).points).toEqual([]);
    expect((await readRecentPrices(setup().rest, terms)).points).toHaveLength(1);
  });
  it.each(["wrong market", "wrong row market", "future sequence", "reversed sequence", "zero price", "invalid date", "too many", "malformed"])("refuses %s instead of drawing an empty or misleading chart", async (kind) => {
    const body = reply();
    if (kind === "wrong market") body.market = "native_local:8";
    if (kind === "wrong row market") body.trades = [{ ...trade, market: "native_local:8" }];
    if (kind === "future sequence") body.seq = 18;
    if (kind === "reversed sequence") body.trades = [{ ...trade, seq: 20 }, trade];
    if (kind === "zero price") body.trades = [{ ...trade, price: "0" }];
    if (kind === "invalid date") body.trades = [{ ...trade, ts_ms: 8640000000000001 }];
    if (kind === "too many") body.trades = Array.from({ length: 501 }, () => trade);
    await expect(readRecentPrices(setup(kind === "malformed" ? {} : body).rest, terms)).rejects.toThrow();
  });
  it("does not round tiny prices to zero or large integers through a float", async () => {
    const tiny = await readRecentPrices(setup().rest, { ...terms, lot: 10n ** 38n, baseDecimals: 0, quoteDecimals: 38 });
    expect(tiny.points[0].price).toBe(`0.${"0".repeat(72)}1`);
    const large = await readRecentPrices(setup(reply([{ ...trade, price: "9007199254740993" }])).rest, terms);
    expect(large.points[0].price).toBe("9007199254740.993");
  });
  it("preserves rate limits for slower refreshes", async () => {
    await expect(readRecentPrices(setup({ error: "slow down" }, 429).rest, terms)).rejects.toMatchObject({ status: 429 });
  });
  it("bounds a stalled body and ignores replies after cancellation", async () => {
    vi.useFakeTimers();
    const send = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({ start() {} })));
    const rest = createVenueRest({ baseUrl: "https://venue.test", fetch: send });
    const request = readRecentPrices(rest, terms);
    const failure = expect(request).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(RECENT_PRICES_TIMEOUT_MS); await failure;
    expect(send.mock.calls[0][1]?.signal?.aborted).toBe(true);
    const stop = new AbortController(); stop.abort();
    await expect(readRecentPrices(rest, terms, stop.signal)).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("cancels an active read even if the transport ignores abort and replies late", async () => {
    let finish!: (response: Response) => void;
    const send = vi.fn<typeof fetch>(() => new Promise((resolve) => { finish = resolve; }));
    const rest = createVenueRest({ baseUrl: "https://venue.test", fetch: send });
    const stop = new AbortController(); const result = readRecentPrices(rest, terms, stop.signal);
    const failed = expect(result).rejects.toThrow(); stop.abort(); await failed;
    expect(send.mock.calls[0][1]?.signal?.aborted).toBe(true);
    finish(new Response(JSON.stringify(reply()))); await Promise.resolve();
  });
});
