import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { QUERY_KEYS } from "../constants";
import { useBookLevels, useDepthBook, useSimpleBook } from "./useBookLevels";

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

it("requests and refreshes the deep display separately from the executable top of book", async () => {
  const service = await import("../utils/orderbookService/venue/service");
  const book = vi.fn().mockResolvedValue({ bids: [["2","55"]], asks: [] });
  const spy = vi.spyOn(service, "venueService").mockReturnValue({ book } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const top = { bids: [["2","1"]], asks: [] };
  client.setQueryData(QUERY_KEYS.orderBook("m"), top);
  const hook = renderHook(() => useDepthBook("m"), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  try {
    await waitFor(() => expect(hook.result.current.data?.bids).toEqual([["2","55"]]));
    expect(book).toHaveBeenCalledWith("m", 200, expect.any(AbortSignal));
    expect(client.getQueryData(QUERY_KEYS.orderBook("m"))).toEqual(top);
    const deep = client.getQueryCache().getAll().find(q => q.state.data !== top);
    expect(deep?.options.refetchInterval).toBe(30_000);
    expect(hook.result.current.isError).toBe(false);
    book.mockRejectedValueOnce(new Error("offline"));
    await act(() => hook.result.current.refetch());
    await waitFor(() => expect(hook.result.current.isError).toBe(true));
  } finally { hook.unmount(); client.clear(); spy.mockRestore(); }
});

it("cancels obsolete grouped display reads and keeps late data out of the selected book", async () => {
  const service = await import("../utils/orderbookService/venue/service");
  const late: ((value: { asks: string[][]; bids: string[][] }) => void)[] = [];
  const book = vi.fn((_id: string, _depth: number, _signal?: AbortSignal) =>
    new Promise<{ asks: string[][]; bids: string[][] }>(resolve => { late.push(resolve); }));
  const spy = vi.spyOn(service, "venueService").mockReturnValue({ book } as never);
  const client = new QueryClient();
  const raw = { asks: [["1", "3"]], bids: [] };
  client.setQueryData(QUERY_KEYS.orderBook("m"), raw);
  const useDisplay: (market: string, multiple: 10 | 100) => ReturnType<typeof useDepthBook> = useDepthBook;
  const hook = renderHook(({ id, multiple }: { id: string; multiple: 10 | 100 }) => useDisplay(id, multiple), {
    initialProps: { id: "m", multiple: 10 as 10 | 100 },
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  try {
    await waitFor(() => expect(book).toHaveBeenCalledOnce());
    const first = client.getQueryCache().getAll().find(q => q.state.fetchStatus === "fetching");
    expect(first?.meta?.errorShownInline).toBe(true);
    expect(first?.options.retry).toBe(false);
    expect(first?.options.networkMode).toBe("always");
    expect(first?.options.gcTime).toBe(0);
    expect(book.mock.calls[0][2]?.aborted).toBe(false);
    hook.rerender({ id: "m", multiple: 100 });
    await waitFor(() => expect(book).toHaveBeenCalledTimes(2));
    expect(book.mock.calls[0][2]?.aborted).toBe(true);
    hook.rerender({ id: "other", multiple: 100 });
    await waitFor(() => expect(book).toHaveBeenCalledTimes(3));
    expect(book.mock.calls[1][2]?.aborted).toBe(true);
    expect(book.mock.calls[2].slice(0, 2)).toEqual(["other", 200]);
    const fresh = { asks: [["100", "5"]], bids: [] };
    await act(async () => { late[2](fresh); });
    await waitFor(() => expect(hook.result.current.data).toEqual(fresh));
    await act(async () => { late[1](raw); late[0](raw); });
    expect(hook.result.current.data).toEqual(fresh);
    expect(client.getQueryData(QUERY_KEYS.orderBook("m"))).toBe(raw);
    expect(book).toHaveBeenCalledTimes(3);
  } finally { hook.unmount(); client.clear(); spy.mockRestore(); }
});

it("distinguishes a pending Simple book from a failed read and recovers without quoting stale levels", async () => {
  const service = await import("../utils/orderbookService/venue/service");
  const book = vi.fn().mockRejectedValueOnce(new Error("offline"));
  const spy = vi.spyOn(service, "venueService").mockReturnValue({ book } as never);
  const client = new QueryClient();
  const key = QUERY_KEYS.orderBook("simple");
  const hook = renderHook(() => useSimpleBook("simple"), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  try {
    expect(hook.result.current.levels).toBeNull();
    expect(hook.result.current.failed).toBe(false);
    await waitFor(() => expect(hook.result.current.failed).toBe(true));
    expect(book).toHaveBeenCalledOnce();
    const query = client.getQueryCache().find({ queryKey: key });
    expect(query?.meta?.errorShownInline).toBe(true);
    expect(query?.options.networkMode).toBe("always");
    const fresh = { asks: [["2", "10"]], bids: [] };
    book.mockResolvedValueOnce(fresh);
    act(() => hook.result.current.retry());
    await waitFor(() => expect(hook.result.current.levels).toEqual(fresh));
    const read = hook.result.current.readCurrent;
    expect(read()).toEqual(fresh);
    act(() => { client.setQueryData(key, fresh, { updatedAt: Date.now() - 60_001 }); });
    await waitFor(() => expect(hook.result.current.failed).toBe(true));
    expect(hook.result.current.levels).toBeNull();
    expect(read()).toBeNull();
    act(() => { client.setQueryData(key, fresh); });
    await waitFor(() => expect(hook.result.current.levels).toEqual(fresh));
    book.mockRejectedValueOnce(new Error("offline again"));
    await act(async () => { await client.refetchQueries({ queryKey: key }); });
    await waitFor(() => expect(hook.result.current.failed).toBe(true));
    expect(client.getQueryData(key)).toEqual(fresh);
    expect(hook.result.current.levels).toBeNull();
    expect(read()).toBeNull();
  } finally { hook.unmount(); client.clear(); spy.mockRestore(); }
});
