// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readResultBalances, RESULT_BALANCES_TIMEOUT_MS } from "./resultBalances";
import { createVenueRest } from "@/venue/rest";
import { VenueError } from "@/venue/errors";
import { ss58 } from "@/venue/codec";

const main = ss58(`0x${"01".repeat(32)}`);
const assets = [{ id: "native", ticker: "PDEX", decimal: 12 }, { id: "local:7", ticker: "USDT", decimal: 6 }];
const body = () => ({ seq: 40, main, balances: [
  { asset: "native", free: "9007199254740993000000000001", reserved: "12300000000000" },
  { asset: "local:7", free: "70000000", reserved: "0" },
] });
const run = (read: (signal: AbortSignal) => Promise<ReturnType<typeof body>>, signal?: AbortSignal) =>
  readResultBalances({ read, main, orderId: 40, assets }, signal);
afterEach(() => vi.useRealTimers());
describe("balances observed at or after the accepted order", () => {
  it("uses the real gateway shape and keeps exact free/reserved amounts", async () => {
    const send = vi.fn(async () => new Response(JSON.stringify(body())));
    const rest = createVenueRest({ baseUrl: "https://gateway.test", fetch: send });
    expect(await run((signal) => rest.balances("token", undefined, signal))).toMatchObject({ seq: 40, rows: [
      { assetId: "native", ticker: "PDEX", decimals: 12, free: "9007199254740993.000000000001", reserved: "12.3" },
      { assetId: "local:7", ticker: "USDT", decimals: 6, free: "70", reserved: "0" },
    ] });
    expect(send).toHaveBeenCalledWith("https://gateway.test/v1/balances", expect.objectContaining({
      headers: { authorization: "Bearer token" }, cache: "no-store", signal: expect.any(AbortSignal),
    }));
  });
  it("treats an absent asset as zero only in a complete current wallet response", async () => {
    expect((await run(async () => ({ ...body(), balances: [] }))).rows.map((row) => row.free)).toEqual(["0", "0"]);
  });
  it.each(["behind", "wrong wallet", "duplicate", "invalid amount", "overflow"])("rejects %s evidence", async (kind) => {
    const value = body();
    if (kind === "behind") value.seq = 39;
    if (kind === "wrong wallet") value.main = ss58(`0x${"02".repeat(32)}`);
    if (kind === "duplicate") value.balances.push(value.balances[0]);
    if (kind === "invalid amount") value.balances[0].free = "-1";
    if (kind === "overflow") value.balances[0].reserved = (1n << 128n).toString();
    await expect(run(async () => value)).rejects.toMatchObject({ reason: kind === "behind" ? "behind" : "failed" });
  });
  it.each([0, -1, NaN, Infinity, 1.5])("rejects invalid order reference %s before reading", async (orderId) => {
    const read = vi.fn(async () => body());
    await expect(readResultBalances({ read, main, orderId, assets })).rejects.toMatchObject({ reason: "failed" });
    expect(read).not.toHaveBeenCalled();
  });
  it("keeps a locked read separate from transport failure", async () => {
    await expect(run(async () => { throw new VenueError({ kind: "locked", message: "raw" }); })).rejects.toMatchObject({ reason: "locked" });
    await expect(run(async () => { throw new Error("private diagnostic"); })).rejects.toMatchObject({ reason: "failed" });
  });
  it("bounds a stalled read, aborts it and ignores a late answer", async () => {
    vi.useFakeTimers(); let finish!: (value: ReturnType<typeof body>) => void; let signal!: AbortSignal;
    const promise = run((stop) => { signal = stop; return new Promise((resolve) => { finish = resolve; }); });
    const rejected = expect(promise).rejects.toMatchObject({ reason: "failed" });
    await vi.advanceTimersByTimeAsync(RESULT_BALANCES_TIMEOUT_MS); await rejected;
    expect(signal.aborted).toBe(true); finish(body()); await Promise.resolve();
  });
  it("never starts a cancelled read and cancels an active one", async () => {
    const stop = new AbortController(); stop.abort(); const read = vi.fn(async () => body());
    await expect(run(read, stop.signal)).rejects.toThrow(); expect(read).not.toHaveBeenCalled();
    const active = new AbortController(); let signal!: AbortSignal;
    const promise = run((s) => { signal = s; return new Promise(() => undefined); }, active.signal);
    const rejected = expect(promise).rejects.toThrow(); active.abort(); await rejected; expect(signal.aborted).toBe(true);
  });
});
