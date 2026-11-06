import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { useSimpleOrder } from "./useSimpleOrder";
import type { OrderArgs } from "../utils/orderbookService/venue/service";

const mock = vi.hoisted(() => ({ trade: vi.fn(), trader: { mainAddress: "wallet-a", tradeAddress: "key-a" } }));
vi.mock("./venueQueries", () => ({ useTrader: () => mock.trader }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: () => ({ trade: mock.trade }) }) }));
let client: QueryClient;
afterEach(() => { client?.clear(); vi.clearAllMocks(); });
it("keeps the wallet, key and market that submitted the accepted trade", async () => {
  mock.trader = { mainAddress: "wallet-a", tradeAddress: "key-a" };
  let finish!: (value: unknown) => void;
  mock.trade.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  client = new QueryClient();
  const view = renderHook(() => useSimpleOrder(), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  const args = { market: { id: "market-a" } } as OrderArgs;
  let pending!: ReturnType<typeof view.result.current.mutateAsync>;
  await act(async () => { pending = view.result.current.mutateAsync(args); });
  mock.trader = { mainAddress: "wallet-b", tradeAddress: "key-b" };
  args.market.id = "market-b"; view.rerender();
  finish({ orderId: 31, outcome: "all" });
  await expect(pending).resolves.toMatchObject({ balanceTarget: { mainAddress: "wallet-a", tradeAddress: "key-a", marketId: "market-a", orderId: 31 } });
  view.unmount();
});

it.each(["unknown"])("does not attach a result balance read to %s", async (outcome) => {
  mock.trade.mockResolvedValue({ orderId: 31, outcome }); client = new QueryClient();
  const view = renderHook(() => useSimpleOrder(), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await act(async () => { expect(await view.result.current.mutateAsync({ market: { id: "m" } } as OrderArgs)).not.toHaveProperty("balanceTarget"); });
  view.unmount();
});

it("attaches a checked balance read to a resting order, whose funds can be held", async () => {
  mock.trade.mockResolvedValue({ orderId: 31, outcome: "resting", restingBase: "5" }); client = new QueryClient();
  const view = renderHook(() => useSimpleOrder(), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await act(async () => { expect(await view.result.current.mutateAsync({ market: { id: "m" } } as OrderArgs))
    .toMatchObject({ balanceTarget: { marketId: "m", orderId: 31 }, restingBase: "5" }); });
  view.unmount();
});
