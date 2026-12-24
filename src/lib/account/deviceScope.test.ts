import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDeviceScope, deviceAmountText, deviceLimits, MAX_SCOPE_MARKETS, quoteMarkets, scopePlan } from "./deviceScope";

const input = {
  markets: ["native-local:7"], quoteDecimals: 6, perOrder: "1000", rolling: "5000",
  block: 1000, dailyWindow: 7200,
};

const market = (id: string, quote: string) => ({ id, quoteAsset: { id: quote } });

describe("the limits setup opens with (decision K1, #99)", () => {
  it("presets a lower total in a beta release, and the same limit for one trade", () => {
    expect(deviceLimits("beta")).toEqual({ perOrder: "1000", rolling: "1000", windows: 90 });
  });
  it.each(["", undefined])("keeps the usual total in any other build (%j)", stage => {
    expect(deviceLimits(stage)).toEqual({ perOrder: "1000", rolling: "5000", windows: 90 });
  });
  it.each(["beta", ""])("presets limits a scope accepts (%j)", stage => {
    const { perOrder, rolling } = deviceLimits(stage);
    expect(buildDeviceScope({ ...input, perOrder, rolling })).toMatchObject({ daily_notional: `${rolling}000000` });
  });
});

describe("the limits this build opens with", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it.each([["beta", "1000"], ["", "5000"]])("follows the release name the build was given (%j)", async (stage, rolling) => {
    vi.stubEnv("VITE_RELEASE_STAGE", stage);
    vi.resetModules();
    expect((await import("./deviceScope")).DEVICE_LIMITS.rolling).toBe(rolling);
  });
});

describe("the permissions a beginner reviews", () => {
  it.each([
    [{ markets: [] }, S.noMarkets],
    [{ markets: Array(MAX_SCOPE_MARKETS + 1).fill("native-local:7") }, S.tooMany],
    [{ markets: ["native-local:7", "native_local:7"] }, T.marketDetails],
    [{ quoteDecimals: 39 }, T.marketDetails],
    [{ perOrder: "0" }, T.invalid],
    [{ perOrder: "-5" }, T.invalid],
    [{ perOrder: "" }, T.invalid],
    [{ rolling: "abc" }, T.invalid],
    [{ dailyWindow: 0 }, T.networkTiming],
    [{ rolling: "1.1234567" }, T.limitSize],
    [{ rolling: "340282366920938463463374607431769" }, T.limitSize],
    [{ rolling: "999" }, T.invalid],
  ] as [Partial<typeof input>, string][])("uses checked setup guidance for %j", (change, guidance) => {
    expect(guidance).toBeTruthy();
    expect(() => buildDeviceScope({ ...input, ...change })).toThrow(guidance);
  });

  it("keeps equal maximum limits exact and rejects the next unit", () => {
    const max = ((1n << 128n) - 1n).toString();
    const exact = { ...input, quoteDecimals: 0, rolling: max, perOrder: max };
    expect(buildDeviceScope(exact)).toMatchObject({ max_order_notional: max, daily_notional: max });
    expect(() => buildDeviceScope({ ...exact, rolling: (1n << 128n).toString() })).toThrow(T.limitSize);
  });

  it("uses exact quote units, the listed markets and an explicit expiry", () => {
    expect(buildDeviceScope(input)).toEqual({
      markets: ["native_local:7"], max_order_notional: "1000000000",
      daily_notional: "5000000000", expires_at: 649000,
    });
  });
  it("lists every market it is given, in the venue's spelling (decision D7)", () => {
    expect(buildDeviceScope({ ...input, markets: ["native-local:7", "local:2-local:7", "local:3_local:7"] }).markets)
      .toEqual(["native_local:7", "local:2_local:7", "local:3_local:7"]);
  });
  /*
    An EMPTY markets list is not "no markets": the pallet reads it as every
    market, with no quote restriction (HANDOVER.md section 4). An empty list
    must never be sent, for example before the market list loads.
  */
  it("refuses an empty market list, because empty means every market", () => {
    expect(() => buildDeviceScope({ ...input, markets: [] })).toThrow();
  });
  it("refuses a list longer than the cap rather than cutting it short", () => {
    const many = Array.from({ length: MAX_SCOPE_MARKETS + 1 }, (_, i) => `local:${i + 1}_local:7`);
    expect(() => buildDeviceScope({ ...input, markets: many })).toThrow();
    // Positive twin: exactly the cap is accepted, every market kept.
    expect(buildDeviceScope({ ...input, markets: many.slice(0, MAX_SCOPE_MARKETS) }).markets).toHaveLength(MAX_SCOPE_MARKETS);
  });
  it("refuses a market twice or two quote coins in one scope, whose limits would mix units", () => {
    expect(() => buildDeviceScope({ ...input, markets: ["native_local:7", "native-local:7"] })).toThrow();
    expect(() => buildDeviceScope({ ...input, markets: ["native_local:7", "native_local:8"] })).toThrow();
  });
  it.each([
    { markets: [""] }, { markets: ["bad-market"] }, { quoteDecimals: -1 },
    { quoteDecimals: 39 }, { perOrder: "0" }, { perOrder: "NaN" },
    { perOrder: "1.0000001" }, { rolling: "10" }, { dailyWindow: 0 },
    { block: Number.MAX_SAFE_INTEGER }, { perOrder: "340282366920938463463374607431768211456" },
  ])("refuses invalid or unbounded permissions: %j", (change) => {
    expect(() => buildDeviceScope({ ...input, ...change })).toThrow();
  });
  it("does not round a large amount through a float", () => {
    expect(buildDeviceScope({ ...input, perOrder: "9007199254740993.123456", rolling: "9007199254740994" }).max_order_notional)
      .toBe("9007199254740993123456");
  });
  it("shows every approved unit, including tiny and large limits", () => {
    expect(deviceAmountText("1", 24)).toBe("0.000000000000000000000001");
    expect(deviceAmountText("9007199254740993123456", 6)).toBe("9,007,199,254,740,993.123456");
  });
});

describe("the markets a device may trade (decision D7)", () => {
  const list = [market("native-local:7", "local:7"), market("local:2-local:7", "local:7"),
    market("native-local:8", "local:8"), market("local:2-local:7", "local:7")];
  it("lists every market priced in the same coin, once each", () => {
    expect(quoteMarkets(list, "local:7")).toEqual(["native-local:7", "local:2-local:7"]);
  });
  it("lists none for a coin no market uses", () => {
    expect(quoteMarkets(list, "local:9")).toEqual([]);
    // Positive twin: the other coin's market is found.
    expect(quoteMarkets(list, "local:8")).toEqual(["native-local:8"]);
  });
});

/*
  The one review screen (story A3) proposes a scope by itself, so it must say
  when it cannot: never an empty list, never a guessed coin, never a cut list.
*/
describe("the scope the one review screen proposes", () => {
  const list = [market("native-local:7", "local:7"), market("local:2-local:7", "local:7"), market("native-local:8", "local:8")];
  it("is every market priced in the coin of the market the user came from", () => {
    expect(scopePlan(list, "local:7")).toEqual({ state: "ready", markets: ["native-local:7", "local:2-local:7"] });
  });
  it("says the markets are not loaded rather than proposing an empty list", () => {
    expect(scopePlan([], "local:7")).toEqual({ state: "no_markets" });
  });
  it("says the coin is not known rather than guessing one", () => {
    expect(scopePlan(list, null)).toEqual({ state: "unknown_quote" });
    expect(scopePlan(list, "local:9")).toEqual({ state: "unknown_quote" });
  });
  it("refuses a coin with more markets than one scope may list", () => {
    const many = Array.from({ length: MAX_SCOPE_MARKETS + 1 }, (_, i) => market(`local:${i + 1}-local:7`, "local:7"));
    expect(scopePlan(many, "local:7")).toEqual({ state: "too_many", count: MAX_SCOPE_MARKETS + 1 });
    // Positive twin: at the cap it is ready.
    expect(scopePlan(many.slice(1), "local:7").state).toBe("ready");
  });
});
