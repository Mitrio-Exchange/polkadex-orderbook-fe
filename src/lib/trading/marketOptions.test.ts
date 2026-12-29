import { describe, expect, it } from "vitest";

import { marketOptions } from "./marketOptions";
import { MARKET_SWITCH } from "@/copy/marketSwitch";

const A = { id: "native-local:7", name: "PDEX/USDT" };
const B = { id: "local:1-local:7", name: "DOT/USDT" };

describe("the market switcher", () => {
  it("lists every market the venue lists, with the current one selected", () => {
    const r = marketOptions({ list: [A, B], current: A, id: "PDEXUSDT", loading: false, failed: false });
    expect(r.options).toMatchObject([{ value: A.id, label: A.name }, { value: B.id, label: B.name }]);
    expect(r.value).toBe(A.id);
    expect(r.note).toBeNull();
  });

  it.each([
    { failed: true, loading: false, note: MARKET_SWITCH.failed },
    { failed: false, loading: true, note: MARKET_SWITCH.loading },
  ])("does not claim that a retained market is the only one during $note", ({ failed, loading, note }) => {
    const result = marketOptions({ list: [A], current: A, id: A.id, loading, failed });
    expect(result.note).toBe(note);
    expect(result.value).toBe(A.id);
    expect(result.options.map(o => o.value)).toEqual([A.id]);
  });

  it("keeps the current market and says so when the list failed", () => {
    const r = marketOptions({ list: [], current: A, id: "PDEXUSDT", loading: false, failed: true });
    expect(r.options).toMatchObject([{ value: A.id, label: A.name }]);
    expect(r.note).toBe(MARKET_SWITCH.failed);
  });

  it("keeps offering a list it still has when a refresh fails", () => {
    const r = marketOptions({ list: [A, B], current: A, id: "x", loading: false, failed: true });
    expect(r.options.map((o) => o.value)).toEqual([A.id, B.id]);
    expect(r.note).toBeNull();
  });

  it("says the list failed, not that there are no markets, when nothing is listed", () => {
    const failed = marketOptions({ list: [], current: undefined, id: "x", loading: false, failed: true });
    expect(failed.note).toBe(MARKET_SWITCH.failed);
    const empty = marketOptions({ list: [], current: undefined, id: "x", loading: false, failed: false });
    expect(empty.note).toBe(MARKET_SWITCH.none);
  });

  it("never offers an empty select, even with no market resolved", () => {
    const r = marketOptions({ list: undefined, current: undefined, id: "PDEXUSDT", loading: true, failed: false });
    expect(r.options).toMatchObject([{ value: "PDEXUSDT", label: "PDEXUSDT" }]);
    expect(r.note).toBe(MARKET_SWITCH.loading);
  });

  it("keeps an id the list does not have, so the select still shows where you are", () => {
    const r = marketOptions({ list: [B], current: undefined, id: "GONE", loading: false, failed: false });
    expect(r.options.map((o) => o.value)).toEqual(["GONE", B.id]);
    expect(r.value).toBe("GONE");
  });

  it("says there is nothing else when the venue lists one market", () => {
    const r = marketOptions({ list: [A], current: A, id: "x", loading: false, failed: false });
    expect(r.options).toHaveLength(1);
    expect(r.note).toBe(MARKET_SWITCH.none);
  });
});

it("keeps each coin name and the shared favourite flag with the market id", () => {
  const market = { ...B, baseAsset: { name: "Polkadot" }, quoteAsset: { name: "Tether" }, isFavourite: true };
  const result = marketOptions({ list: [A, market], current: A, id: A.id, loading: false, failed: false });
  expect(result.options[1]).toMatchObject({ value: B.id, names: ["Polkadot", "Tether"], favourite: true });
});

it("keeps both ticker symbols searchable when the displayed pair uses different names", () => {
  const pair = { ...A, baseAsset: { name: "Coastal Coin", ticker: "SEA" }, quoteAsset: { ticker: "VDL" } };
  const result = marketOptions({ list: [pair], current: pair, id: A.id, loading: false, failed: false });
  expect(result.options[0].names).toEqual(expect.arrayContaining(["Coastal Coin", "SEA", "VDL"]));
});

it("offers the same fallback label in the finder for a blank pair name", () => {
  const blank = { ...A, name: "   " };
  const result = marketOptions({ list: [blank], current: blank, id: A.id, loading: false, failed: false });
  expect(result.options[0].label).toBe(A.id);
});
