import { toAssetRow, isZeroRow } from "./overview";

const balance = {
  asset: { id: "local:7", name: "Quote", ticker: "VQ", decimal: 6 },
  freeText: "9007199254740993.000001", reservedText: "0.000009", onChainBalance: "10",
};

it("adds only the two exchange amounts at the scale of this coin", () => {
  expect(toAssetRow(balance, "ready", "ready")).toMatchObject({
    id: "local:7", ticker: "VQ", name: "Quote", total: "9007199254740993.00001",
    ready: balance.freeText, held: balance.reservedText, wallet: "10",
  });
});

it.each([".0000001", "-1", "1oops", 1, undefined, (1n << 128n).toString()])(
  "preserves a readable component when the other component is invalid: %s", value => {
    const row = toAssetRow({ ...balance, freeText: value }, "ready", "ready");
    expect(row).toMatchObject({ ready: null, held: balance.reservedText, total: null, wallet: "10" });
    expect(isZeroRow(row)).toBe(false);
  }
);

it("ignores rounded amounts and never hides an unknown part alongside zero", () => {
  const legacy = { ...balance, freeText: undefined, free: 0, reservedText: "0", onChainBalance: "0" };
  const row = toAssetRow(legacy, "ready", "ready");
  expect(row).toMatchObject({ ready: null, held: "0", total: null, wallet: "0" });
  expect(isZeroRow(row)).toBe(false);
});

it.each([["ready", "loading", true], ["failed", "ready", false]] as const)(
  "keeps the two sources independent (%s, %s)", (trading, wallet, tradingReady) => {
    const row = toAssetRow(balance, trading, wallet);
    expect(row.total).toBe(tradingReady ? "9007199254740993.00001" : null);
    expect(row.ready).toBe(tradingReady ? balance.freeText : null);
    expect(row.held).toBe(tradingReady ? balance.reservedText : null);
    expect(row.wallet).toBe(tradingReady ? null : "10");
  }
);

it("hides known zero in every part but keeps a coin held only in waiting trades", () => {
  const zero = { ...balance, freeText: "0.0", reservedText: "0.00", onChainBalance: "0.000" };
  expect(isZeroRow(toAssetRow(zero, "ready", "ready"))).toBe(true);
  expect(isZeroRow(toAssetRow({ ...zero, reservedText: "0.000001" }, "ready", "ready"))).toBe(false);
  expect(isZeroRow(toAssetRow({ ...zero, onChainBalance: undefined }, "ready", "ready"))).toBe(false);
});

it("keeps a native total with an unknown unlocked part visible, including measured zero", () => {
  const native = { ...balance, asset: { ...balance.asset, id: "native" }, freeText: "0", reservedText: "0",
    walletTotalText: "0", onChainBalance: undefined };
  const row = toAssetRow(native, "ready", "ready");
  expect(row).toMatchObject({ wallet: "0", unlocked: null });
  expect(isZeroRow(row)).toBe(false);
  expect(isZeroRow(toAssetRow({ ...native, onChainBalance: "0" }, "ready", "ready"))).toBe(true);
});

it.each(["stale", "failed", "loading"] as const)("withholds both native parts from a %s wallet observation", status => {
  const native = { ...balance, asset: { ...balance.asset, id: "native" }, walletTotalText: "8", onChainBalance: "3" };
  expect(toAssetRow(native, "ready", status)).toMatchObject({
    wallet: null, unlocked: null, cachedWallet: true, ready: balance.freeText,
  });
});
