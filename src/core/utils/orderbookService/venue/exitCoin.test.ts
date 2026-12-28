// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXIT_COIN_TIMEOUT_MS, exitCoin, exitCoinText, plainCoin } from "./exitCoin";

const text = (v: unknown) => ({ toString: () => String(v), toUtf8: () => String(v) });
const some = (values: unknown[]) => ({ isSome: true, unwrap: () => values.map(text) });
const none = { isSome: false, unwrap: () => { throw Error("none"); } };
const api = (symbol: unknown = some(["PDEX"]), decimals: unknown = some([12])) =>
  ({ rpc: { system: { properties: async () => ({ tokenSymbol: symbol, tokenDecimals: decimals }) } } }) as never;
const at = (symbol = "USDT", decimals: unknown = 6) =>
  ({ query: { assets: { metadata: vi.fn(async () => ({ symbol: text(symbol), decimals: text(decimals) })) } } }) as never;
afterEach(() => vi.useRealTimers());

describe("the name and places of a coin that is paid out", () => {
  it("reads the network's own coin and a listed one from the network itself", async () => {
    expect(await exitCoin(api(), at(), "native")).toEqual({ symbol: "PDEX", decimals: 12 });
    const state = at();
    expect(await exitCoin(api(), state, "local:777001")).toEqual({ symbol: "USDT", decimals: 6 });
    expect((state as { query: { assets: { metadata: unknown } } }).query.assets.metadata).toHaveBeenCalledWith("777001");
  });
  it.each([
    ["no published name", api(none, none), at(), "native"],
    ["two native coins", api(some(["A", "B"]), some([1, 2])), at(), "native"],
    ["an empty name", api(), at(""), "local:7"],
    ["a name that is not plain", api(), at("USDT\u202E"), "local:7"],
    ["places out of range", api(), at("USDT", 39), "local:7"],
    ["a coin of another kind", api(), at(), "pool:7"],
    ["no coin list", api(), { query: {} } as never, "local:7"],
  ])("is unknown for %s", async (_name, chain, state, asset) => {
    expect(await exitCoin(chain, state, asset)).toBeNull();
  });
  it("does not hold the payment for a slow answer", async () => {
    vi.useFakeTimers();
    const slow = { rpc: { system: { properties: () => new Promise(() => undefined) } } } as never;
    const read = exitCoin(slow, at(), "native");
    await vi.advanceTimersByTimeAsync(EXIT_COIN_TIMEOUT_MS);
    expect(await read).toBeNull();
  });
});

describe("a listed coin that reads as the network's own", () => {
  const native = { symbol: "PDEX", decimals: 12 };
  it.each(["PDEX", "pdex", "native", "NATIVE"])("is not shown as %s", symbol => {
    expect(plainCoin("local:9", { symbol, decimals: 0 }, native)).toBeNull();
  });
  it("keeps the real one, and other coins", () => {
    expect(plainCoin("native", native, native)).toEqual(native);
    expect(plainCoin("local:7", { symbol: "USDT", decimals: 6 }, null)).toEqual({ symbol: "USDT", decimals: 6 });
  });
});

describe("an amount in whole coins", () => {
  it.each([
    ["935070", { symbol: "USDT", decimals: 6 }, "0.93507 USDT"],
    ["340282366920938463463374607431768211455", { symbol: "BIG", decimals: 18 }, "340282366920938463463.374607431768211455 BIG"],
    ["1", { symbol: "TINY", decimals: 38 }, "0.00000000000000000000000000000000000001 TINY"],
    ["5", { symbol: "WHOLE", decimals: 0 }, "5 WHOLE"],
  ])("writes %s exactly", (units, coin, said) => { expect(exitCoinText(units, coin)).toBe(said); });
  it("says nothing for a coin it does not know", () => { expect(exitCoinText("5", null)).toBeNull(); });
});
