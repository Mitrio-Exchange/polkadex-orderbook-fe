// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVenueRest } from "@/venue/rest";
import { readOrderReadiness, assertOrderEntry } from "./orderReadiness";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";
import { ORDER_READINESS_TIMEOUT_MS } from "@/lib/trade/orderReadiness";

const health = { role: "sequencer", last_ingress_nonce: 40, chain_lag: 0, order_entry_open: true, fatal: false };
const setup = (send = vi.fn(async () => new Response(JSON.stringify(health)))) => ({
  send, rest: createVenueRest({ baseUrl: "https://venue.test", fetch: send }),
});
afterEach(() => vi.useRealTimers());
describe("public order readiness against the gateway's five-field health body", () => {
  it("reads without authentication or a cached response", async () => {
    const { rest, send } = setup(); const before = Date.now();
    expect(await readOrderReadiness(rest)).toMatchObject({ state: "open", checkedAt: expect.any(Number) });
    expect(send).toHaveBeenCalledWith("https://venue.test/v1/healthz", expect.objectContaining({ method: "GET", headers: {}, cache: "no-store", signal: expect.any(AbortSignal) }));
    expect((await readOrderReadiness(rest)).checkedAt).toBeGreaterThanOrEqual(before);
  });
  it.each(["html", "missing", "wrong flag", "offline", "server"])("keeps %s distinct from open or a known pause", async (kind) => {
    const send = vi.fn(async () => {
      if (kind === "offline") throw new Error("offline");
      return new Response(kind === "html" ? "<html>wrong site</html>" : JSON.stringify(kind === "missing" ? {} : { ...health, order_entry_open: kind === "wrong flag" ? "true" : true }), { status: kind === "server" ? 503 : 200 });
    });
    await expect(readOrderReadiness(setup(send).rest)).rejects.toMatchObject({ kind: "invalid", reason: "order_preflight_unavailable" });
  });
  it("bounds a stalled response and aborts the read, including late replies", async () => {
    vi.useFakeTimers(); let finish!: (reply: Response) => void;
    const send = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const promise = readOrderReadiness(setup(send).rest);
    const rejected = expect(promise).rejects.toMatchObject({ kind: "invalid", reason: "order_preflight_unavailable" });
    await vi.advanceTimersByTimeAsync(ORDER_READINESS_TIMEOUT_MS); await rejected;
    expect(send.mock.calls[0][1].signal.aborted).toBe(true);
    finish(new Response(JSON.stringify(health))); await Promise.resolve();
  });
  it("does not fetch after cancellation and stops an in-flight body read", async () => {
    const stop = new AbortController(); stop.abort(); const { rest, send } = setup();
    await expect(readOrderReadiness(rest, stop.signal)).rejects.toThrow(); expect(send).not.toHaveBeenCalled();
    const active = new AbortController();
    const body = new ReadableStream({ start() { /* Deliberately never finishes. */ } });
    const waiting = setup(vi.fn(async () => new Response(body)));
    const promise = readOrderReadiness(waiting.rest, active.signal); const rejected = expect(promise).rejects.toThrow();
    active.abort(); await rejected;
  });
  it.each([
    [true, {}, "halted"], [true, { order_entry_open: false }, "halted"], [true, { fatal: true }, "halted"],
    [false, {}, "open"], [null, {}, "open"], [null, { order_entry_open: false }, "paused"],
  ] as const)("puts a halt on the network (%s) before what the exchange says of itself (%j)", async (halted, fields, state) => {
    const send = vi.fn(async () => new Response(JSON.stringify({ ...health, ...fields })));
    expect(await readOrderReadiness(setup(send).rest, undefined, async () => halted)).toMatchObject({ state });
  });
  it("knows a halt also when the exchange does not answer", async () => {
    const { rest } = setup(vi.fn(async () => { throw Error("offline"); }));
    expect(await readOrderReadiness(rest, undefined, async () => true)).toMatchObject({ state: "halted" });
    await expect(readOrderReadiness(rest, undefined, async () => false)).rejects.toMatchObject({ reason: "order_preflight_unavailable" });
  });
  it("does not wait for a silent exchange once the halt is known", async () => {
    const { rest } = setup(vi.fn(() => new Promise<Response>(() => undefined)));
    expect(await readOrderReadiness(rest, undefined, async () => true)).toMatchObject({ state: "halted" });
  });
  it("says that nothing was sent during a halt, and where to go", () => {
    expect(() => assertOrderEntry({ state: "halted", checkedAt: Date.now() }))
      .toThrow(expect.objectContaining({ reason: "order_preflight_halted", message: T.notSentHalted }));
  });
  it("refuses paused, stopped and stale checks with evidence that no order was sent", () => {
    const now = Date.now();
    expect(() => assertOrderEntry({ state: "open", checkedAt: now })).not.toThrow();
    expect(() => assertOrderEntry({ state: "paused", checkedAt: now })).toThrow();
    expect(() => assertOrderEntry({ state: "stopped", checkedAt: now })).toThrow();
    expect(() => assertOrderEntry({ state: "open", checkedAt: 0 })).toThrow();
  });
});
