import { renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useOpenOrders } from "./useOpenOrders";

const mock = vi.hoisted(() => ({ orders: vi.fn(), mainAddress: "5Main" }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.mainAddress, tradeAddress: "5Trade" } }) }));
vi.mock("./venueQueries", async actual => ({ ...(await actual<typeof import("./venueQueries")>()), useTrader: () => ({}) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: () => mock }) }));
const row = (id: string, ms: number) => ({ orderId: id, side: "Bid", timestamp: new Date(ms) });
const open = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useOpenOrders(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
};
afterEach(() => {
  mock.mainAddress = "5Main";
  onlineManager.setOnline(true);
});

it("gives the time of the read, and puts an order without a date last", async () => {
  const before = Date.now();
  mock.orders.mockResolvedValue({ open: [row("old", 1), row("none", NaN), row("new", 2)] });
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

it("joins repeated retries and ignores a late result for another funding account", async () => {
  let finish!: (value: { open: ReturnType<typeof row>[] }) => void;
  const late = new Promise<{ open: ReturnType<typeof row>[] }>(resolve => { finish = resolve; });
  mock.orders.mockReset().mockRejectedValueOnce(Error("failed")).mockReturnValueOnce(late)
    .mockResolvedValue({ open: [row("current", 2)] });
  const client = new QueryClient();
  const { result, rerender } = renderHook(() => useOpenOrders(undefined, true), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.refetch).toBeTypeOf("function");
  const retry = result.current.refetch!;
  const reads = [retry({ cancelRefetch: false }), retry({ cancelRefetch: false })];
  await waitFor(() => expect(result.current.isLoading).toBe(true));
  expect(mock.orders).toHaveBeenCalledTimes(2);
  mock.mainAddress = "5Other";
  rerender();
  await waitFor(() => expect(result.current.openOrders[0]?.orderId).toBe("current"));
  finish({ open: [row("late", 1)] });
  await Promise.all(reads);
  rerender();
  expect(result.current.openOrders.map(order => order.orderId)).toEqual(["current"]);
  expect(result.current).toMatchObject({ isError: false, isLoading: false, isPaused: false });
  expect(mock.orders).toHaveBeenCalledTimes(3);
  mock.mainAddress = "";
  rerender();
  expect(result.current.refetch).toBeUndefined();
  expect(result.current.openOrders).toEqual([]);
});

it("reports a waiting read paused offline and resumes without a second retry", async () => {
  mock.orders.mockReset().mockRejectedValueOnce(Error("failed")).mockResolvedValue({ open: [] });
  const { result } = open();
  await waitFor(() => expect(result.current.isError).toBe(true));
  onlineManager.setOnline(false);
  expect(result.current.refetch).toBeTypeOf("function");
  const pending = result.current.refetch!({ cancelRefetch: false });
  await waitFor(() => expect(result.current.isPaused).toBe(true));
  expect(mock.orders).toHaveBeenCalledTimes(1);
  onlineManager.setOnline(true);
  await pending;
  await waitFor(() => expect(result.current.isPaused).toBe(false));
  expect(result.current).toMatchObject({ isLoading: false, isError: false, openOrders: [] });
  expect(mock.orders).toHaveBeenCalledTimes(2);
});
