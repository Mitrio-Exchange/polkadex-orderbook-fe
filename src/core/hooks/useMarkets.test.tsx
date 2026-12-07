import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const MARKETS = [
  { id: "native-local:7", name: "Unit/VQ", baseAsset: { id: "native" }, quoteAsset: { id: "local:7" } },
  { id: "native-local:9", name: "Unit/NEW", baseAsset: { id: "native" }, quoteAsset: { id: "local:9" } },
];
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ favoriteMarkets: [], onUserFavoriteMarketPush: vi.fn() }) }));
vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ markets: MARKETS, isReady: true, isError: false }),
}));
vi.mock("./useTickers", () => ({
  useTickers: () => ({ tickerLoading: false, tickers: [{ market: "native-local:7", close: 1.024, closeText: "1.0240000000000000001", quoteVolume: null, priceChangePercent24Hr: null }] }),
}));

import { useMarkets } from "./useMarkets";

describe("the markets every screen lists", () => {
  it("carry their last price, and an unpriced market's stays unknown rather than 0", () => {
    const { result } = renderHook(() => useMarkets());
    expect(result.current.list.map((m) => [m.id, m.last])).toEqual([["native-local:7", "1.0240000000000000001"], ["native-local:9", null]]);
    expect(result.current.list[0].volume).toBeNull();
    expect(Number.isNaN(result.current.list[0].price_change_percent_num)).toBe(true);
  });

  it("stay unfiltered when the search filters the priced tokens", () => {
    const { result } = renderHook(() => useMarkets());
    act(() => result.current.handleFieldChange({ target: { value: "zzz" } } as never));
    expect(result.current.marketTokens).toEqual([]);
    expect(result.current.list).toHaveLength(2);
  });

  it("say how many tickers were read, so a screen can tell a failed read from a venue without 24-hour figures (#52)", () => {
    const { result } = renderHook(() => useMarkets());
    expect(result.current.tickersRead).toBe(1);
    expect(result.current.tickerLoading).toBe(false);
  });
});
