import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { VenueError } from "@/venue/errors";

const UNIT = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const VQ = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };

let addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
let chain: { onChainBalances?: Map<string, number>; isOnChainBalanceError: boolean } = {
  onChainBalances: undefined,
  isOnChainBalanceError: false,
};
const balances = vi.fn();

vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, assets: [UNIT, VQ] }),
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
  venueService: () => ({ account: () => ({ balances }) }),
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
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  chain = { onChainBalances: undefined, isOnChainBalanceError: false };
});

describe("useFunds on the venue", () => {
  it("shows a balance not read yet as unknown, never as 0 (CLAUDE.md)", () => {
    balances.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useFunds(), { wrapper });
    expect(figures(result.current.balances)).toEqual([
      ["native", Number.NaN, Number.NaN, ""],
      ["local:7", Number.NaN, Number.NaN, ""],
    ]);
  });

  it("once read, gives each asset its balance, and 0 to an asset the venue does not list", async () => {
    balances.mockResolvedValue([{ asset: VQ, free: 5, reserved: 1.5 }]);
    chain = { onChainBalances: new Map([["native", 900], ["local:7", 0]]), isOnChainBalanceError: false };
    const { result } = renderHook(() => useFunds(), { wrapper });
    await waitFor(() => expect(result.current.balances[1].free).toBe(5));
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
  });

  it("reports a failed read instead of listing zeros", async () => {
    balances.mockRejectedValue(new VenueError({ kind: "locked", message: "Unlock your trading account to see its orders and balances." }));
    const { result } = renderHook(() => useFunds(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(Number.isNaN(result.current.balances[0].free)).toBe(true);
  });
});
