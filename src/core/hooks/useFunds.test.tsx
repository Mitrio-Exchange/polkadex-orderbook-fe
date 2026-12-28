import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { VenueError } from "@/venue/errors";

const UNIT = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const VQ = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };

let addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
let chain: { onChainBalances?: Map<string, string>; isOnChainBalanceError: boolean } = {
  onChainBalances: undefined,
  isOnChainBalanceError: false,
};
const balances = vi.fn(), deposits = vi.fn();
const catalogue = { isReady: true, isError: false, assets: [UNIT, VQ] };

vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => catalogue,
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: addresses }),
}));
vi.mock("./useOnChainBalances", () => ({
  useOnChainBalances: () => ({ ...chain, isOnChainBalanceLoading: false, isOnChainBalanceSuccess: !!chain.onChainBalances }),
}));
vi.mock("./venueQueries", async (actual) => ({
  ...(await actual<typeof import("./venueQueries")>()),
  useTrader: () => ({ ...addresses, pair: () => undefined }),
}));
vi.mock("../utils/orderbookService/venue/service", () => ({
  venueService: () => ({ account: () => ({ balances, deposits }) }),
}));

const { useFunds } = await import("./useFunds");

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const figures = (rows: { asset: { id: string }; free: number; reserved: number; onChainBalance: string }[]) =>
  rows.map((b) => [b.asset.id, b.free, b.reserved, b.onChainBalance]);

beforeEach(() => {
  balances.mockReset();
  Object.assign(catalogue, { isReady: true, isError: false, assets: [UNIT, VQ] });
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  chain = { onChainBalances: undefined, isOnChainBalanceError: false };
});

describe("useFunds on the venue", () => {
  it("returns fresh account rows after a successful refresh and withholds cached rows on failure", async () => {
    const initial = [{ asset: VQ, free: 2, freeText: "2", reserved: 0 }];
    const funded = [{ asset: VQ, free: 30, freeText: "30.000001", reserved: 0 }];
    balances.mockResolvedValueOnce(initial);
    const { result } = renderHook(() => useFunds(), { wrapper });
    await waitFor(() => expect(result.current.tradingBalanceState).toBe("ready"));
    balances.mockResolvedValueOnce(funded);
    await act(async () => expect(await result.current.refreshTradingBalance()).toEqual(funded));
    balances.mockRejectedValue(new VenueError({ kind: "locked", message: "locked" }));
    await act(async () => expect(await result.current.refreshTradingBalance()).toBeNull());
  });
  it("returns no fresh balance without a trading account", async () => {
    addresses.tradeAddress = "";
    const { result } = renderHook(() => useFunds(), { wrapper });
    expect(await result.current.refreshTradingBalance()).toBeNull();
    expect(balances).not.toHaveBeenCalled();
  });
  it("shows a balance not read yet as unknown, never as 0", () => {
    balances.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useFunds(), { wrapper });
    expect(result.current.tradingBalanceState).toBe("loading");
    expect(figures(result.current.balances)).toEqual([
      ["native", Number.NaN, Number.NaN, ""],
      ["local:7", Number.NaN, Number.NaN, ""],
    ]);
  });

  it("once read, gives each asset its balance, and 0 to an asset the venue does not list", async () => {
    balances.mockResolvedValue([{ asset: VQ, free: 5, freeText: "5", reserved: 1.5 }]);
    chain = { onChainBalances: new Map([["native", "900"], ["local:7", "0"]]), isOnChainBalanceError: false };
    const { result } = renderHook(() => useFunds(), { wrapper });
    await waitFor(() => expect(result.current.balances[1].free).toBe(5));
    expect(result.current.tradingBalanceState).toBe("ready");
    expect(figures(result.current.balances)).toEqual([
      ["native", 0, 0, "900"],
      ["local:7", 5, 1.5, "0"],
    ]);
    expect(result.current.isError).toBe(false);
  });

  it("asks nothing without a trading account, whose key every venue read needs", () => {
    addresses = { mainAddress: "5Main", tradeAddress: "" };
    const { result } = renderHook(() => useFunds(), { wrapper });
    expect(balances).not.toHaveBeenCalled();
    expect(result.current.balances.every((b) => Number.isNaN(b.free))).toBe(true);
    expect(result.current.tradingBalanceState).toBe("loading");
  });

  it("reports a failed read instead of listing zeros", async () => {
    balances.mockRejectedValue(new VenueError({ kind: "locked", message: "Unlock your trading account to see its orders and balances." }));
    const { result } = renderHook(() => useFunds(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.tradingBalanceState).toBe("failed");
    expect(result.current.tradingBalanceError).toMatchObject({ kind: "locked" });
    expect(Number.isNaN(result.current.balances[0].free)).toBe(true);
  });
});

it("does not treat retained trading funds as a successful refresh", async () => {
  balances.mockResolvedValue([{ asset: VQ, free: 5, freeText: "5", reserved: 0 }]);
  chain.isOnChainBalanceError = true;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(() => useFunds(), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await waitFor(() => expect(view.result.current.tradingBalanceState).toBe("ready"));
  expect(view.result.current.tradingBalanceError).toBeNull();
  balances.mockRejectedValue(new VenueError({ kind: "locked", message: "locked" }));
  await act(async () => { await view.result.current.refreshTradingBalance(); });
  await waitFor(() => expect(view.result.current.tradingBalanceState).toBe("failed"));
  expect(view.result.current.balances[1].freeText).toBe("5");
  balances.mockResolvedValue([{ asset: VQ, free: 2, freeText: "2", reserved: 3 }]);
  await act(async () => { await view.result.current.refreshTradingBalance(); });
  await waitFor(() => expect(view.result.current.tradingBalanceState).toBe("ready"));
  expect(view.result.current.balances[1].freeText).toBe("2");
  view.unmount(); client.clear();
});

it("reads what is on the way only for a screen that asks", async () => {
  balances.mockResolvedValue([]);
  deposits.mockReset().mockResolvedValue([{ status: "PENDING: the venue has not applied it yet", asset: VQ, amountText: "7", amount: 7 }]);
  renderHook(() => useFunds(), { wrapper });
  await waitFor(() => expect(balances).toHaveBeenCalled());
  expect(deposits).not.toHaveBeenCalled();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => useFunds({ onTheWay: "deposits" }), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.onTheWay.toExchange).toEqual(new Map([["local:7", "7"]])));
});

it("lists a coin once when the coin list names it twice", async () => {
  balances.mockResolvedValue([]);
  catalogue.assets = [UNIT, VQ, { ...UNIT }];
  const { result } = renderHook(() => useFunds(), { wrapper });
  await waitFor(() => expect(result.current.balances.map((b) => b.asset.id)).toEqual([UNIT.id, VQ.id]));
});

it("passes exact chain and venue text through even when the summary number rounds", async () => {
  const exact = "9007199254740993.000001";
  balances.mockResolvedValue([{ asset: VQ, free: Number(exact), freeText: exact, reserved: 0 }]);
  chain = { onChainBalances: new Map([["local:7", exact]]), isOnChainBalanceError: false };
  const { result } = renderHook(() => useFunds(), { wrapper });
  await waitFor(() => expect(result.current.balances[1].freeText).toBe(exact));
  expect(result.current.balances[1].onChainBalance).toBe(exact);
  expect(result.current.balances[0].freeText).toBe("0");
});

it("distinguishes the wallet read from a failed trading read and stale cached wallet data", async () => {
  balances.mockRejectedValue(new VenueError({ kind: "locked", message: "locked" }));
  const { result, rerender } = renderHook(() => useFunds(), { wrapper });
  expect(result.current.walletBalanceState).toBe("loading");
  chain = { onChainBalances: new Map([["native", "10"]]), isOnChainBalanceError: false };
  rerender();
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.walletBalanceState).toBe("ready");
  chain.isOnChainBalanceError = true;
  rerender();
  expect(result.current.balances[0].onChainBalance).toBe("10"); // React Query can retain data after a failed refresh.
  expect(result.current.walletBalanceState).toBe("failed");
});

it("distinguishes a confirmed absent asset from a reported balance lacking exact amounts", async () => {
  balances.mockResolvedValue([{ asset: VQ, free: 9, reserved: 1.5 }]);
  const { result } = renderHook(() => useFunds(), { wrapper });
  await waitFor(() => expect(result.current.tradingBalanceState).toBe("ready"));
  expect(result.current.balances[0]).toMatchObject({ freeText: "0", reservedText: "0" });
  expect(result.current.balances[1].freeText).toBeUndefined();
  expect(result.current.balances[1].reservedText).toBeUndefined();
});

it("distinguishes a failed asset catalogue from a pending read and a ready one", () => {
  addresses = { mainAddress: "", tradeAddress: "" };
  catalogue.isReady = false;
  const { result, rerender } = renderHook(() => useFunds(), { wrapper });
  expect(result.current.assetsState).toBe("loading");
  catalogue.isError = true; rerender();
  expect(result.current.assetsState).toBe("failed");
  Object.assign(catalogue, { isReady: true, isError: false, assets: [UNIT, VQ] }); rerender();
  expect(result.current.assetsState).toBe("ready");
});
