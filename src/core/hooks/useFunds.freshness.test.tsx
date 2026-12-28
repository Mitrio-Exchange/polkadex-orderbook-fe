import { act, cleanup, renderHook } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VenueError } from "@/venue/errors";
import { QUERY_KEYS } from "../constants";
import { useFunds } from "./useFunds";
import { refreshFunds } from "./venueQueries";

const sources = vi.hoisted(() => ({ balances: vi.fn(), holdings: vi.fn() }));
const mainAddress = "5Main";
const tradeAddress = "5Trade";
const coin = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const assets = [coin];
const exchange = [{ asset: coin, free: 5, freeText: "5", reserved: 2, reservedText: "2" }];
const wallet = new Map([["native", "10"]]);

vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, isError: false, assets }),
}));
vi.mock("../providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress, tradeAddress } }),
}));
vi.mock("./venueQueries", async actual => ({
  ...(await actual<typeof import("./venueQueries")>()),
  useTrader: () => ({ mainAddress, tradeAddress, pair: () => undefined }),
}));
vi.mock("../utils/orderbookService/venue/service", () => ({
  venueService: () => ({ account: () => ({ balances: sources.balances }), walletHoldings: sources.holdings }),
}));

describe("Funds when a source silently stops reporting", () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T11:00:00Z"));
    focusManager.setFocused(false);
    sources.balances.mockReset().mockReturnValue(new Promise(() => undefined));
    sources.holdings.mockReset().mockReturnValue(new Promise(() => undefined));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false, refetchOnWindowFocus: false } } });
  });
  afterEach(() => {
    cleanup();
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

  it("refreshes a spendable-only cache into separate exact wallet and unlocked amounts", async () => {
    const view = open(Date.now(), Date.now());
    expect(view.result.current.balances[0]).toMatchObject({ onChainBalance: "10" });
    expect(view.result.current.balances[0].walletTotalText).toBeUndefined();
    sources.holdings.mockResolvedValue({ total: new Map([["native", "14.000000000001"]]), spendable: new Map([["native", "4"]]) });
    await act(async () => {
      await client.invalidateQueries({ queryKey: QUERY_KEYS.onChainBalances(mainAddress) });
      await vi.advanceTimersByTimeAsync(5);
    });
    expect(sources.holdings).toHaveBeenCalledWith(mainAddress);
    expect(view.result.current.balances[0]).toMatchObject({ onChainBalance: "4", walletTotalText: "14.000000000001" });
    expect(view.result.current.walletBalanceState).toBe("ready");
  });

  it("updates a changed native total while the unlocked wallet map stays the same", async () => {
    const view = open(Date.now(), Date.now());
    const setTotal = async (amount: string) => {
      await act(async () => {
        client.setQueryData(QUERY_KEYS.onChainBalances(mainAddress), { spendable: wallet, total: new Map([["native", amount]]) });
        await vi.advanceTimersByTimeAsync(5);
      });
    };
    await setTotal("19");
    expect(view.result.current.balances[0].walletTotalText).toBe("19");
    await setTotal("18");
    expect(view.result.current.balances[0]).toMatchObject({ walletTotalText: "18", onChainBalance: "10" });
  });

  it.each(["wallet", "exchange"] as const)("identifies only the old %s reading when Funds opens", source => {
    const now = Date.now(), old = now - 300_000;
    const view = open(source === "exchange" ? old : now, source === "wallet" ? old : now);
    expect(view.result.current.walletBalanceState).toBe(source === "wallet" ? "stale" : "ready");
    expect(view.result.current.tradingBalanceState).toBe(source === "exchange" ? "stale" : "ready");
  });

  it("expires without another user action and restores only the source read again", async () => {
    const view = open(Date.now(), Date.now());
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
  });

  it.each(["wallet", "exchange"] as const)("withholds a future-dated %s read after the clock moves back", source => {
    const now = Date.now(), future = now + 120_000;
    const view = open(source === "exchange" ? future : now, source === "wallet" ? future : now);
    expect(view.result.current.walletBalanceState).toBe(source === "wallet" ? "stale" : "ready");
    expect(view.result.current.tradingBalanceState).toBe(source === "exchange" ? "stale" : "ready");
  });

  it("keeps a silent pending refresh stale after a minute and recovers on a successful read", async () => {
    focusManager.setFocused(true);
    let finish!: (rows: typeof exchange) => void;
    sources.balances.mockReturnValue(new Promise<typeof exchange>(resolve => { finish = resolve; }));
    const view = open(Date.now(), Date.now());
    await act(async () => { await vi.advanceTimersByTimeAsync(60_002); }); // the notice of the 60,001 ms timer runs one tick later
    expect(sources.balances).toHaveBeenCalledTimes(1);
    expect(view.result.current.tradingBalanceState).toBe("stale");
    expect(view.result.current.walletBalanceState).toBe("stale");
    await act(async () => { finish(exchange); await vi.advanceTimersByTimeAsync(5); });
    expect(view.result.current.tradingBalanceState).toBe("ready");
    expect(view.result.current.walletBalanceState).toBe("stale");
  });

  it("keeps the last fresh exchange reading on the screen while a timed read runs", async () => {
    focusManager.setFocused(true);
    const view = open(Date.now(), Date.now());
    await act(async () => { await vi.advanceTimersByTimeAsync(30_001); });
    expect(sources.balances).toHaveBeenCalledTimes(1);
    expect(view.result.current.tradingBalanceState).toBe("ready");
    expect(view.result.current.balances[0].freeText).toBe("5");
  });

  it("marks the reading old at once after a transfer, until both sources are read again", async () => {
    const view = open(Date.now(), Date.now());
    await act(async () => { void refreshFunds(client); await vi.advanceTimersByTimeAsync(1); });
    expect(view.result.current.tradingBalanceState).toBe("stale");
    expect(view.result.current.walletBalanceState).toBe("stale");
  });

  it("stops timed exchange reads after the device reports a locked key", async () => {
    focusManager.setFocused(true);
    sources.balances.mockRejectedValue(new VenueError({ kind: "locked", message: "locked" }));
    const view = open(Date.now(), Date.now());
    await act(async () => { await vi.advanceTimersByTimeAsync(180_000); });
    expect(sources.balances).toHaveBeenCalledTimes(1);
    expect(view.result.current.tradingBalanceState).toBe("failed");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await vi.advanceTimersByTimeAsync(5);
    });
    expect(sources.balances).toHaveBeenCalledTimes(1);
  });

  it("checks both sources when a suspended tab returns before its timers run", async () => {
    const view = open(Date.now(), Date.now());
    vi.setSystemTime(Date.now() + 120_000);
    await act(async () => { focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(5); });
    expect(sources.holdings).toHaveBeenCalledTimes(1);
    expect(sources.balances).toHaveBeenCalledTimes(1);
    expect(view.result.current.walletBalanceState).toBe("stale");
    expect(view.result.current.tradingBalanceState).toBe("stale");
  });

  it("keeps a 59-second-old reading and expires each source at its own deadline", async () => {
    const now = Date.now();
    const view = open(now - 59_000, now - 30_000);
    expect(view.result.current.tradingBalanceState).toBe("ready");
    expect(view.result.current.walletBalanceState).toBe("ready");
    await act(async () => { await vi.advanceTimersByTimeAsync(1_005); });
    expect(view.result.current.tradingBalanceState).toBe("stale");
    expect(view.result.current.walletBalanceState).toBe("ready");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(view.result.current.walletBalanceState).toBe("stale");
    await act(async () => {
      client.setQueryData(QUERY_KEYS.onChainBalances(mainAddress), wallet);
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(view.result.current.walletBalanceState).toBe("ready");
    expect(view.result.current.tradingBalanceState).toBe("stale");
  });
});
