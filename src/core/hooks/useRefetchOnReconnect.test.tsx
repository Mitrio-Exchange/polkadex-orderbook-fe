import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { useRefetchOnReconnect } from "./useRefetchOnReconnect";
import { notifyStreamReconnected } from "../helpers/streamHealth";

/*
 * End to end with a real QueryClient: a reconnect announced by the websocket
 * client must refetch the book snapshot that is on screen, and must stop doing
 * so once the provider unmounts.
 */
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const fetchBook = vi.fn(async () => ({ asks: [], bids: [] }));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(
    () => {
      useRefetchOnReconnect(client);
      return useQuery({ queryKey: ["orderBook", "PDEX-1"], queryFn: fetchBook });
    },
    { wrapper }
  );
  return { fetchBook, hook };
};

describe("useRefetchOnReconnect", () => {
  it("refetches an on-screen snapshot when the socket comes back", async () => {
    const { fetchBook, hook } = setup();
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    expect(fetchBook).toHaveBeenCalledTimes(1);

    // staleTime Infinity: nothing else would ever refetch this.
    notifyStreamReconnected();
    await waitFor(() => expect(fetchBook).toHaveBeenCalledTimes(2));
    hook.unmount();
  });

  it("stops listening when unmounted", async () => {
    const { fetchBook, hook } = setup();
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    hook.unmount();
    notifyStreamReconnected();
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchBook).toHaveBeenCalledTimes(1);
  });
});
