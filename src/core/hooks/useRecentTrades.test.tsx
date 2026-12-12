import { act, renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { QUERY_KEYS, RECENT_TRADES_LIMIT } from "../constants";
import { useRecentTrades } from "./useRecentTrades";

const read = vi.hoisted(() => vi.fn());
vi.mock("../utils/orderbookService/venue/service", () => ({
  venueService: () => ({ recentTrades: read }),
}));

it("exposes a failed recent read, retries the same pair and clears the failure", async () => {
  const market = "native-local:7";
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  read.mockRejectedValueOnce(new Error("GET /v1/trades")).mockResolvedValueOnce([{ price: 7.25, qty: 1 }]);
  const { result } = renderHook(() => useRecentTrades(market), { wrapper });
  await waitFor(() => expect(client.getQueryState(QUERY_KEYS.recentTrades(market))?.status).toBe("error"));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current).toMatchObject({ isError: true, isFetching: false, list: [] });
  expect(client.getQueryCache().find({ queryKey: QUERY_KEYS.recentTrades(market) })?.meta?.errorShownInline).toBe(true);
  await act(async () => { await result.current.refetch(); });
  await waitFor(() => expect(result.current).toMatchObject({ isError: false, list: [{ price: 7.25, qty: 1 }] }));
  expect(read).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenLastCalledWith(market, RECENT_TRADES_LIMIT);
});

it("keeps cached trades during one shared refresh and accepts a subsequent stream update", async () => {
  read.mockReset();
  const market = "native-local:8";
  const key = QUERY_KEYS.recentTrades(market);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(key, [{ price: 8, qty: 1 }]);
  const wrapper = ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  let fail!: (reason: Error) => void;
  read.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
  const { result } = renderHook(() => useRecentTrades(market), { wrapper });
  act(() => { void result.current.refetch(); void result.current.refetch(); });
  await waitFor(() => expect(result.current).toMatchObject({ isFetching: true, loading: false, list: [{ price: 8 }] }));
  expect(read).toHaveBeenCalledTimes(1);
  act(() => fail(new Error("offline")));
  await waitFor(() => expect(result.current).toMatchObject({ isError: true, isFetching: false, list: [{ price: 8 }] }));
  act(() => { client.setQueryData(key, [{ price: 9, qty: 1 }]); });
  await waitFor(() => expect(result.current).toMatchObject({ isError: false, list: [{ price: 9 }] }));
});

it("distinguishes a paused initial read from a successful empty list", async () => {
  read.mockReset();
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const online = onlineManager.isOnline();
  onlineManager.setOnline(false);
  const { result, unmount } = renderHook(() => useRecentTrades("native-local:9"), { wrapper });
  try {
    expect(result.current).toMatchObject({ isPaused: true, isFetching: false, list: [] });
    expect(read).not.toHaveBeenCalled();
  } finally {
    unmount();
    client.clear();
    onlineManager.setOnline(online);
  }
});
