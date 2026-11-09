import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLocalDepositLimit } from "./useLocalDepositLimit";
const mock = vi.hoisted(() => ({ read: vi.fn(), connected: true, genesis: "0xchain" }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "0xchain", rpcUrl: "wss://fixture.invalid" } } }));
vi.mock("../utils/orderbookService/venue/localDepositLimit", () => ({ readLocalDepositLimit: (...args: unknown[]) => mock.read(...args) }));
const api = { genesisHash: { toHex: () => mock.genesis }, runtimeVersion: { specVersion: { toString: () => "1" } } };
vi.mock("../providers/public/nativeApi", () => ({ useNativeApi: () => ({ api, connected: mock.connected }) }));
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const limit = { balance: 10n, minimum: 1n, max: 9n, blocked: null };
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mock.connected = true; mock.genesis = "0xchain"; mock.read.mockReset().mockResolvedValue(limit);
});
afterEach(() => client.clear());

it("does not read for native deposits or withdrawals, and reads for an enabled local coin", async () => {
  const view = renderHook(({ requested }) => useLocalDepositLimit("wallet-a", "local:7", requested), { wrapper, initialProps: { requested: false } });
  expect(mock.read).not.toHaveBeenCalled(); expect(view.result.current.limit).toBeNull();
  view.rerender({ requested: true });
  await waitFor(() => expect(view.result.current.limit).toEqual(limit));
  expect(mock.read).toHaveBeenCalledWith(api, "wallet-a", "local:7", expect.any(AbortSignal));
  mock.connected = false; view.rerender({ requested: true });
  expect(view.result.current.limit).toBeNull(); expect(view.result.current.failed).toBe(true);
});
it("isolates wallets and coins, cancels old work, and ignores a late old result", async () => {
  let late!: (value: typeof limit) => void;
  mock.read.mockImplementationOnce(() => new Promise(resolve => { late = resolve; }));
  const view = renderHook(({ main, coin }) => useLocalDepositLimit(main, coin, true), { wrapper, initialProps: { main: "wallet-a", coin: "local:7" } });
  await waitFor(() => expect(mock.read).toHaveBeenCalledOnce());
  const oldSignal = mock.read.mock.calls[0][3] as AbortSignal;
  view.rerender({ main: "wallet-b", coin: "local:8" });
  await waitFor(() => expect(view.result.current.limit).toEqual(limit));
  expect(oldSignal.aborted).toBe(true);
  expect(mock.read).toHaveBeenLastCalledWith(api, "wallet-b", "local:8", expect.any(AbortSignal));
  await act(async () => late({ ...limit, max: 100n }));
  expect(view.result.current.limit?.max).toBe(9n);
});
it("does not read a different chain or expose data cached for the expected chain", async () => {
  const view = renderHook(() => useLocalDepositLimit("wallet-a", "local:7", true), { wrapper });
  await waitFor(() => expect(view.result.current.limit).toEqual(limit));
  mock.genesis = "0xother"; view.rerender();
  expect(view.result.current.limit).toBeNull(); expect(view.result.current.failed).toBe(true);
  await view.result.current.refresh(); expect(mock.read).toHaveBeenCalledOnce();
});
