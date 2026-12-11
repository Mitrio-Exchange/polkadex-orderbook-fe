import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QUERY_KEYS } from "@orderbook/core/constants";
import { SubscriptionProvider } from "./provider";

const data = vi.hoisted(() => ({
  wallet: "wallet-a",
  callbacks: [] as Array<(balances: unknown[]) => void>,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/wallet" }));
vi.mock("../profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: data.wallet, tradeAddress: "key" } }) }));
vi.mock("../../public/settings", () => ({ useSettingsProvider: () => ({}) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, markets: [] }),
}));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => ({ watch: {
    tickers: () => ({ close() {} }), orders: () => ({ close() {} }),
    balances: (_trader: unknown, update: (rows: unknown[]) => void) => {
      data.callbacks.push(update);
      return { close() {} };
    },
  } }),
}));
it("a late balance callback from the last wallet cannot populate the new wallet", () => {
  const client = new QueryClient();
  const page = () => <QueryClientProvider client={client}><SubscriptionProvider marketId="">
    <span />
  </SubscriptionProvider></QueryClientProvider>;
  const view = render(page());
  const former = data.callbacks[0];
  former([{ freeText: "1" }]);
  expect(client.getQueryData(QUERY_KEYS.tradingBalances("wallet-a"))).toEqual([{ freeText: "1" }]);
  data.wallet = "wallet-b";
  view.rerender(page());
  data.callbacks[1]([{ freeText: "2" }]);
  former([{ freeText: "99" }]);
  expect(client.getQueryData(QUERY_KEYS.tradingBalances("wallet-b"))).toEqual([{ freeText: "2" }]);
  view.unmount(); client.clear();
});
