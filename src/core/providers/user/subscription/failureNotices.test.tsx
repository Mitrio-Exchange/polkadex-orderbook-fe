import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SHELL } from "@/copy/shell";
import { VenueError, type VenueErrorKind } from "@/venue/errors";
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

// The venue's own words name keys, proxies and endpoints. None of them is for a screen.
const raw = "proxy 5F3sa2TJ is not registered for this account at /v1/stream";

it.each<VenueErrorKind>(["locked", "not_registered", "proxy_not_registered", "unregistered_proxy", "wrong_account", "scope_expired"])(
  "sends a person to this device's setup when a stream stops with %s", (kind) => {
    mount();
    data.balances!(new VenueError({ kind, message: raw }));
    expect(data.error).toHaveBeenCalledExactlyOnceWith(SHELL.updatesNeedDevice);
  });

it.each<VenueErrorKind>(["network", "config", "malformed", "forbidden", "server"])(
  "says live updates stopped, and how to start them, after %s", (kind) => {
    mount();
    data.tickers!(new VenueError({ kind, message: raw }));
    expect(data.error).toHaveBeenCalledExactlyOnceWith(SHELL.updatesStopped);
  });

it("points to History when an order update cannot be read", () => {
  mount();
  data.orders!(null);
  expect(data.error).toHaveBeenCalledExactlyOnceWith(SHELL.newTradesFailed);
});
