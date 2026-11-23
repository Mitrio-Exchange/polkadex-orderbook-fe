import { describe, expect, it } from "vitest";

import {
  columnTotal,
  isZeroRow,
  overviewState,
  toAssetRow,
  visibleRows,
} from "./overview";

const row = (
  ticker: string,
  trading: number | null,
  funding: number | null,
  inOrders: number | null = 0
) => ({ id: ticker, ticker, trading, funding, inOrders });

describe("toAssetRow", () => {
  it("keeps an unknown balance as null rather than turning it into zero", () => {
    const r = toAssetRow({ asset: { ticker: "PDEX" }, free: undefined, onChainBalance: "" });
    expect(r.trading).toBeNull();
    expect(r.funding).toBeNull();
    expect(r.trading).not.toBe(0);
  });

  it("parses the strings the API actually sends", () => {
    const r = toAssetRow({ asset: { id: "1", ticker: "USDT" }, free: "10.5", onChainBalance: 3 });
    expect(r).toEqual({
      id: "1", ticker: "USDT", name: undefined,
      trading: 10.5, funding: 3, inOrders: null,
    });
  });

  it("falls back to a readable ticker rather than showing nothing", () => {
    expect(toAssetRow({ asset: { name: "Polkadex" } }).ticker).toBe("Polkadex");
    expect(toAssetRow({ asset: null }).ticker).toBe("?");
  });
});

describe("isZeroRow", () => {
  it("is true only when every figure we have is zero", () => {
    expect(isZeroRow(row("A", 0, 0, 0))).toBe(true);
    expect(isZeroRow(row("B", 0, 1, 0))).toBe(false);
  });

  it("is FALSE when nothing is known", () => {
    /*
      The important case. Hiding a row whose balances failed to load would tell
      the user they hold none of that asset on the strength of a failed read.
      "Hide zero balances" must not become "hide balances we could not fetch".
    */
    expect(isZeroRow(row("C", null, null, null))).toBe(false);
  });

  it("ignores the unknown figures and judges on the known ones", () => {
    expect(isZeroRow(row("D", 0, null, null))).toBe(true);
    expect(isZeroRow(row("E", null, 5, null))).toBe(false);
  });

  it("does not let a known inOrders decide a row with unknown balances", () => {
    /*
      THE BUG THIS CAUGHT. The first version asked "is every figure we have
      zero?" across all three columns, so { trading: null, funding: null,
      inOrders: 0 } was hidden - one zero, in the column that is not a balance,
      deciding that an asset whose balances failed to load should disappear.
    */
    expect(isZeroRow(row("F", null, null, 0))).toBe(false);
  });

  it("keeps a row visible when funds are committed to orders", () => {
    // 0 tradable and 0 on chain with 5 resting is not an empty position.
    expect(isZeroRow(row("G", 0, 0, 5))).toBe(false);
  });
});

describe("visibleRows", () => {
  it("hides zero rows by default and shows everything when asked", () => {
    const rows = [row("A", 0, 0), row("B", 1, 0), row("C", null, null)];
    expect(visibleRows(rows, true).map((r) => r.ticker)).toEqual(["B", "C"]);
    expect(visibleRows(rows, false)).toHaveLength(3);
  });
});

describe("columnTotal", () => {
  it("never adds unlike coins together: with no prices that sum means nothing", () => {
    expect(columnTotal([row("A", 1, 10), row("B", 2, 20)], "trading")).toEqual({
      value: null, complete: true, mixed: true,
    });
  });

  it("gives one coin's total with its ticker", () => {
    expect(columnTotal([row("A", 1, 10), row("B", 0, 20)], "trading")).toEqual({
      value: 1, complete: true, ticker: "A",
    });
  });

  it("returns null, NOT zero, when nothing is known", () => {
    // A hardcoded total is a claim about someone's wealth. See handover 1.4.
    const t = columnTotal([row("A", null, null)], "funding");
    expect(t.value).toBeNull();
    expect(t.value).not.toBe(0);
  });

  it("marks a partial read as incomplete instead of quietly under-reporting", () => {
    const t = columnTotal([row("A", 5, 0), row("B", null, 0)], "trading");
    expect(t).toEqual({ value: 5, complete: false, ticker: "A" });
  });

  it("distinguishes a genuine zero total from an unknown one", () => {
    expect(columnTotal([row("A", 0, 0)], "trading")).toEqual({
      value: 0, complete: true, ticker: undefined,
    });
  });

  it("is null for an empty list rather than 0", () => {
    expect(columnTotal([], "trading").value).toBeNull();
  });
});

describe("overviewState", () => {
  it("checks failure before emptiness", () => {
    // "You have no assets" is a claim about the user's holdings.
    expect(overviewState({ isLoading: false, isError: true, rowCount: 0 })).toBe("failed");
    expect(overviewState({ isLoading: false, isError: false, rowCount: 0 })).toBe("no-assets");
  });

  it("loads first, and is ready with rows", () => {
    expect(overviewState({ isLoading: true, isError: true, rowCount: 0 })).toBe("loading");
    expect(overviewState({ isLoading: false, isError: false, rowCount: 2 })).toBe("ready");
  });

  it("treats a NaN count as empty rather than ready", () => {
    expect(overviewState({ isLoading: false, isError: false, rowCount: NaN })).toBe("no-assets");
  });
});
