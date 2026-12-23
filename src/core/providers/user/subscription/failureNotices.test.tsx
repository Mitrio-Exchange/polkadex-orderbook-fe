import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SHELL } from "@/copy/shell";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { VenueError } from "@/venue/errors";
import { SubscriptionProvider } from "./provider";

type Fail = (error: VenueError) => void;
const data = vi.hoisted(() => ({
  error: vi.fn(), balances: undefined as Fail | undefined, tickers: undefined as Fail | undefined,
  orders: undefined as ((view: unknown) => void) | undefined,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/wallet" }));
vi.mock("../profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet", tradeAddress: "key" } }) }));
vi.mock("../../public/settings", () => ({ useSettingsProvider: () => ({ onHandleError: data.error }) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, markets: [] }),
}));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => ({ watch: {
    tickers: (_update: unknown, fail: Fail) => { data.tickers = fail; return { close() {} }; },
    orders: (_trader: unknown, update: (view: unknown) => void) => { data.orders = update; return { close() {} }; },
    balances: (_trader: unknown, _update: unknown, fail: Fail) => { data.balances = fail; return { close() {} }; },
  } }),
}));

beforeEach(() => void data.error.mockClear());

const mount = () => {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><SubscriptionProvider marketId=""><span /></SubscriptionProvider></QueryClientProvider>);
};

it("words a stopped stream through the deck", () => {
  mount();
  data.balances!(new VenueError({ kind: "unregistered_proxy", message: "proxy 5F3sa2TJ is not registered" }));
  data.tickers!(new VenueError({ kind: "config", message: "bad url" }));
  data.balances!(new VenueError({ kind: "invalid", message: keyElsewhereMessage() }));
  expect(data.error.mock.calls).toEqual([[SHELL.updatesNeedDevice], [SHELL.updatesStopped], [keyElsewhereMessage()]]);
});

it("points to History when an order update cannot be read", () => {
  mount();
  data.orders!(null);
  expect(data.error).toHaveBeenCalledExactlyOnceWith(SHELL.newTradesFailed);
});
