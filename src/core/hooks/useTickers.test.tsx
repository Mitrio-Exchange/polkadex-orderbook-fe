import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const MARKETS = [
  { id: "PDEX-1", name: "PDEX/USDT", price_tick_size: 0.0001 },
  { id: "NEW-1", name: "NEW/USDT", price_tick_size: 0.0001 },
];

vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ markets: MARKETS }),
}));
vi.mock("./useRecentTrades", () => ({ useRecentTrades: () => ({ list: [] }) }));
vi.mock("../utils/orderbookService", () => ({
  engineOrderbookService: {
    query: {
      getTicker: async (id: string) => {
        // A new listing with no trades: the server errors for this one market.
        if (id === "NEW-1") throw new Error("no ticker");
        return { market: id, open: 1, close: 1.1, currentPrice: 1.1 };
      },
    },
  },
}));

import { useTickers } from "./useTickers";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe("useTickers", () => {
  it("one market's failed ticker does not blank every other market", async () => {
    /*
      THE DEFECT: Promise.all. One rejected getTicker failed the whole query,
      so a single new listing with no trades removed the price and change from
      every market in the list.
    */
    const { result } = renderHook(() => useTickers("PDEX-1"), { wrapper });
    await waitFor(() => expect(result.current.tickers).toHaveLength(1));
    expect(result.current.tickers[0]).toMatchObject({
      market: "PDEX-1",
      priceChangePercent24Hr: 10,
    });
  });

  it("an unpriced market's change is unknown, not 0%", async () => {
    const { result } = renderHook(() => useTickers("NEW-1"), { wrapper });
    await waitFor(() => expect(result.current.tickers).toHaveLength(1));
    expect(result.current.currentTicker.priceChangePercent24Hr).toBeNull();
  });
});
