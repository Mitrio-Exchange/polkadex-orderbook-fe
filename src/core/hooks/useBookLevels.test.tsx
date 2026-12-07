import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import { QUERY_KEYS } from "../constants";
import { useBookLevels } from "./useBookLevels";

it("reads the latest successful book at approval time and refuses old or failed cached data", async () => {
  const client = new QueryClient();
  const key = QUERY_KEYS.orderBook("m");
  const book = { asks: [["2","1"]], bids: [] };
  client.setQueryData(key, book);
  const hook = renderHook(() => useBookLevels("m"), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  const read = hook.result.current!.readCurrent;
  expect(read()).toEqual(book);
  const changed = { ...book, asks: [["3","1"]] };
  act(() => { client.setQueryData(key, changed); });
  expect(read()).toEqual(changed);
  await act(async () => { await client.invalidateQueries({ queryKey: key, refetchType: "none" }); });
  expect(read()).toBeNull();
  act(() => { client.setQueryData(key, book, { updatedAt: Date.now() - 60_001 }); });
  expect(read()).toBeNull();
  act(() => { client.setQueryData(key, book, { updatedAt: Date.now() + 60_000 }); });
  expect(read()).toBeNull();
  act(() => { client.setQueryData(key, book); });
  await act(async () => { await client.fetchQuery({ queryKey: key, retry: false,
    queryFn: async () => { throw new Error("offline"); } }).catch(() => undefined); });
  expect(read()).toBeNull();
  hook.unmount(); client.clear();
});

it("updates the visible estimate when a cached book is invalidated or its refresh fails", async () => {
  const client = new QueryClient(), key = QUERY_KEYS.orderBook("shown");
  const book = { asks: [["2", "1"]], bids: [] };
  client.setQueryData(key, book);
  const hook = renderHook(() => useBookLevels("shown")?.readCurrent() ?? null, {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  expect(hook.result.current).toEqual(book);
  await act(async () => { await client.invalidateQueries({ queryKey: key, refetchType: "none" }); });
  await waitFor(() => expect(hook.result.current).toBeNull());
  act(() => { client.setQueryData(key, book); });
  await waitFor(() => expect(hook.result.current).toEqual(book));
  await act(async () => { await client.fetchQuery({ queryKey: key, staleTime: 0, retry: false,
    queryFn: async () => { throw new Error("offline"); } }).catch(() => undefined); });
  await waitFor(() => expect(hook.result.current).toBeNull());
  hook.unmount(); client.clear();
});
