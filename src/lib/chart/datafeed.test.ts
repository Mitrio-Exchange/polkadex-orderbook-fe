import { describe, it, expect, vi, afterEach } from "vitest";

import { fetchHistory, chartConfigured } from "./datafeed";

/*
 * The network half. Two properties here are about what leaves the browser, not
 * about parsing: no secret header by default, and no request at all for a
 * market the feed cannot resolve.
 */

const ok = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const args = { marketName: "WETH/USDT", resolution: "60" as const, fromMs: 0, toMs: 60_000 };

afterEach(() => vi.restoreAllMocks());

describe("fetchHistory", () => {
  it("is configured in this build", () => {
    // SERVER_BASE_URL comes from the env allowlist; if this fails, every other
    // test here is testing the "no request possible" path by accident.
    expect(chartConfigured()).toBe(true);
  });

  it("calls its OWN origin, with no headers at all", async () => {
    /*
      The gateway secret is the gateway's only protection, so the browser never
      has it: a server-side proxy adds it. And a same-origin GET with no custom
      header is a simple request - no CORS preflight doubling every poll against
      a feed capped at 100,000 requests a month for everyone.
    */
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ s: "no_data" }));
    await fetchHistory(args);
    expect(String(spy.mock.calls[0][0])).toMatch(/^\/datafeed\/gateway\/history\?/);
    const init = spy.mock.calls[0][1] as RequestInit;
    expect(init.headers).toBeUndefined();
  });

  it("requests the ticker pair and returns parsed bars", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      ok({ s: "ok", t: [1000], o: [1], h: [1], l: [1], c: [1], v: [1] })
    );
    const out = await fetchHistory(args);
    expect(String(spy.mock.calls[0][0])).toContain("symbol=WETH&vs_currency=USDT&resolution=60");
    expect(out.kind).toBe("bars");
    expect(out.status).toBe(200);
  });

  it("makes no request at all for an asset-id pair", async () => {
    // A request that can only 404 costs a slot of the shared monthly cap.
    const spy = vi.spyOn(globalThis, "fetch");
    const out = await fetchHistory({ ...args, marketName: "8-6" });
    expect(spy).not.toHaveBeenCalled();
    expect(out.kind).toBe("error");
  });

  it("reports the HTTP status, so a 429 can be told apart", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(ok({ error: "slow down" }, 429));
    const out = await fetchHistory(args);
    expect(out).toMatchObject({ kind: "error", status: 429 });
  });

  it("names the missing proxy when a 200 comes back as HTML", async () => {
    /*
      The SPA fallback serves index.html for any unknown path, including
      /datafeed/... when nginx has no proxy route. That is a 200 and a JSON
      parse error, which otherwise reads as a broken feed.
    */
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true, status: 200,
      json: async () => { throw new SyntaxError("Unexpected token <"); },
      text: async () => "<!doctype html>",
    } as unknown as Response);
    const out = await fetchHistory(args);
    expect(out.kind === "error" && out.message).toMatch(/proxy/);
  });

  it("never throws, even when fetch itself rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchHistory(args)).resolves.toMatchObject({ kind: "error", status: null });
  });

  it("stops when the caller aborts, without throwing", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          (init as RequestInit).signal?.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
          );
        })
    );
    const controller = new AbortController();
    const pending = fetchHistory({ ...args, signal: controller.signal });
    controller.abort();
    await expect(pending).resolves.toMatchObject({ kind: "error" });
  });
});
