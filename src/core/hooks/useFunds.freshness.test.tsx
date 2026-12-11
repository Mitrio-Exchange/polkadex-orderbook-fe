import { act, renderHook } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QUERY_KEYS } from "../constants";
import { useFunds } from "./useFunds";

const sources = vi.hoisted(() => ({ balances: vi.fn(), holdings: vi.fn() }));
const mainAddress = "5Main";
const tradeAddress = "5Trade";
const coin = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const exchange = [{ asset: coin, free: 5, freeText: "5", reserved: 2, reservedText: "2" }];
const wallet = new Map([["native", "10"]]);

vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, isError: false, assets: [coin] }),
}));
vi.mock("../providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress, tradeAddress } }),
}));
vi.mock("./venueQueries", async actual => ({
  ...(await actual<typeof import("./venueQueries")>()),
  useTrader: () => ({ mainAddress, tradeAddress, pair: () => undefined }),
}));
vi.mock("../utils/orderbookService/venue/service", () => ({
  venueService: () => ({ account: () => ({ balances: sources.balances }), holdings: sources.holdings }),
}));

describe("Funds when a source silently stops reporting", () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T11:00:00Z"));
    focusManager.setFocused(false);
    sources.balances.mockReset().mockReturnValue(new Promise(() => undefined));
    sources.holdings.mockReset().mockReturnValue(new Promise(() => undefined));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  });
  afterEach(() => {
    client.clear();
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  });

  function open(exchangeAt: number, walletAt: number) {
    client.setQueryData(QUERY_KEYS.tradingBalances(mainAddress), exchange, { updatedAt: exchangeAt });
    client.setQueryData(QUERY_KEYS.onChainBalances(mainAddress), wallet, { updatedAt: walletAt });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => useFunds(), { wrapper });
  }

  it.each(["wallet", "exchange"] as const)("identifies only the old %s reading when Funds opens", source => {
    const now = Date.now(), old = now - 300_000;
    const view = open(source === "exchange" ? old : now, source === "wallet" ? old : now);
    try {
      expect(view.result.current.walletBalanceState).toBe(source === "wallet" ? "stale" : "ready");
      expect(view.result.current.tradingBalanceState).toBe(source === "exchange" ? "stale" : "ready");
    } finally { view.unmount(); }
  });

  it("expires without another user action and restores only the source read again", async () => {
    const view = open(Date.now(), Date.now());
    try {
      expect(view.result.current.walletBalanceState).toBe("ready");
      expect(view.result.current.tradingBalanceState).toBe("ready");
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(view.result.current.walletBalanceState).toBe("stale");
      expect(view.result.current.tradingBalanceState).toBe("stale");

      await act(async () => {
        client.setQueryData(QUERY_KEYS.tradingBalances(mainAddress), exchange);
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(view.result.current.tradingBalanceState).toBe("ready");
      expect(view.result.current.walletBalanceState).toBe("stale");
      expect(view.result.current.balances[0].freeText).toBe("5");
    } finally { view.unmount(); }
  });
});
