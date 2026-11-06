import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useDepositProgress } from "./useDepositProgress";

const mock = vi.hoisted(() => ({ main: "wallet-a", gatewayUrl: "https://node.invalid", read: vi.fn() }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "chain", venueId: 0, pallet: "VenueSettlement", get gatewayUrl() { return mock.gatewayUrl; } } } }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main } }) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ depositProgress: mock.read }) }));
const target = { mainAddress: "wallet-a", genesisHash: "chain", venueId: 0, pallet: "VenueSettlement", gatewayUrl: "https://node.invalid",
  receipt: { state: "finalized" as const, hash: "hash", blockHash: "block", ingressNonce: "41" } };
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => { mock.main = "wallet-a"; mock.gatewayUrl = target.gatewayUrl; mock.read.mockReset().mockResolvedValue("waiting"); client = new QueryClient(); });
afterEach(() => { client.clear(); vi.useRealTimers(); });
it("reads only the finalized transfer's nonce and deduplicates refresh clicks", async () => {
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await waitFor(() => expect(result.current.checking).toBe(false));
  expect(mock.read).toHaveBeenCalledWith("41", expect.any(AbortSignal));
  mock.read.mockResolvedValue("applied");
  await act(async () => { await Promise.all([result.current.refresh(), result.current.refresh()]); });
  await waitFor(() => expect(result.current.state).toBe("applied"));
  expect(mock.read).toHaveBeenCalledTimes(2);
});
it("does not apply a late result to another wallet or keep an old refresh usable", async () => {
  let resolve!: (state: string) => void;
  mock.read.mockReturnValue(new Promise(r => { resolve = r; }));
  const { result, rerender, unmount } = renderHook(() => useDepositProgress(target), { wrapper });
  const oldRefresh = result.current.refresh;
  await waitFor(() => expect(mock.read).toHaveBeenCalledOnce());
  const signal = mock.read.mock.calls[0][1] as AbortSignal;
  mock.main = "wallet-b"; rerender();
  expect(signal.aborted).toBe(true); expect(result.current.state).toBe("failed");
  await act(async () => { resolve("applied"); await oldRefresh(); });
  expect(result.current.state).toBe("failed"); expect(mock.read).toHaveBeenCalledOnce();
  unmount(); await oldRefresh(); expect(mock.read).toHaveBeenCalledOnce();
});
it("does not query a replacement gateway with the previous context", () => {
  mock.gatewayUrl = "https://other.invalid";
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  expect(result.current.state).toBe("failed"); expect(mock.read).not.toHaveBeenCalled();
});
it("reports a read failure and allows a read-only retry", async () => {
  mock.read.mockRejectedValueOnce(Error("offline"));
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await waitFor(() => expect(result.current.state).toBe("failed"));
  await act(async () => { await result.current.refresh(); });
  await waitFor(() => expect(result.current.state).toBe("waiting"));
});
it("stops automatic polling after one minute without calling it a failed transfer", async () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(70_000); });
  const reads = mock.read.mock.calls.length;
  expect(reads).toBeGreaterThan(1); expect(result.current.state).toBe("waiting");
  await act(async () => { await vi.advanceTimersByTimeAsync(70_000); });
  expect(mock.read).toHaveBeenCalledTimes(reads);
});
