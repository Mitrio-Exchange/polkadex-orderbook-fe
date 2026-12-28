import { renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useOpenOrders } from "./useOpenOrders";

const mock = vi.hoisted(() => ({ orders: vi.fn() }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" } }) }));
vi.mock("./venueQueries", async actual => ({ ...(await actual<typeof import("./venueQueries")>()), useTrader: () => ({}) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: () => mock }) }));
const row = (id: string, ms: number) => ({ orderId: id, side: "Bid", timestamp: new Date(ms) });
const open = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useOpenOrders(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
};
afterEach(() => onlineManager.setOnline(true));

it("gives the time of the read, and puts an order without a date last", async () => {
  const before = Date.now();
  mock.orders.mockResolvedValue({ open: [row("none", NaN), row("old", 1), row("new", 2)] });
  const { result } = open();
  expect(result.current).toMatchObject({ isLoading: true, checkedAt: undefined });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.checkedAt).toBeGreaterThanOrEqual(before);
  expect(result.current.openOrders.map(order => order.orderId)).toEqual(["new", "old", "none"]);
});
it("does not call the list empty while the first read waits for a connection", () => {
  onlineManager.setOnline(false);
  expect(open().result.current).toMatchObject({ isLoading: true, checkedAt: undefined });
});
it("reports a failed first read as failed, not as loading", async () => {
  mock.orders.mockRejectedValue(Error("offline"));
  const { result } = open();
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current).toMatchObject({ isLoading: false, checkedAt: undefined });
});
