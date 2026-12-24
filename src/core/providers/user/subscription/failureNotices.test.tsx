import { act, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SHELL } from "@/copy/shell";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { UNLOCK } from "@/copy/unlock";
import { isLockedOut, keyOpened } from "@/lib/account/lockedOut";
import { VenueError } from "@/venue/errors";
import { SubscriptionProvider } from "./provider";

type Fail = (error: VenueError) => void;
const data = vi.hoisted(() => ({
  error: vi.fn(), balances: undefined as Fail | undefined, tickers: undefined as Fail | undefined,
  orders: undefined as ((view: unknown) => void) | undefined,
  ordersFail: undefined as Fail | undefined, opened: [] as string[], closed: [] as string[], key: "key",
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/wallet" }));
vi.mock("../profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet", tradeAddress: data.key } }) }));
vi.mock("../../public/settings", () => ({ useSettingsProvider: () => ({ onHandleError: data.error }) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ isReady: true, markets: [] }),
}));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => ({ watch: {
    tickers: (_update: unknown, fail: Fail) => { data.tickers = fail; data.opened.push("tickers"); return { close() {} }; },
    orders: (_trader: unknown, update: (view: unknown) => void, fail: Fail) => { data.orders = update; data.ordersFail = fail; data.opened.push("orders"); return { close() { data.closed.push("orders"); } }; },
    balances: (_trader: unknown, _update: unknown, fail: Fail) => { data.balances = fail; data.opened.push("balances"); return { close() { data.closed.push("balances"); } }; },
  } }),
}));

beforeEach(() => { data.error.mockClear(); data.opened = []; data.closed = []; data.key = "key"; });

const mount = () => {
  const client = new QueryClient();
  const ui = () => <QueryClientProvider client={client}><SubscriptionProvider marketId=""><span /></SubscriptionProvider></QueryClientProvider>;
  const view = render(ui());
  return { ...view, again: () => view.rerender(ui()) };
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

describe("a locked key", () => {
  const locked = () => new VenueError({ kind: "locked", message: UNLOCK.read });
  it("is not a failure: the page asks for it, and the account's updates start again when it is open", () => {
    mount();
    act(() => { data.balances!(locked()); data.ordersFail!(locked()); });
    expect(data.error).not.toHaveBeenCalled();
    expect(isLockedOut()).toBe(true);
    data.opened = [];
    act(() => keyOpened());
    expect(isLockedOut()).toBe(false);
    // The market's updates never needed the key, so they go on.
    expect(data.opened.sort()).toEqual(["balances", "orders"]);
    expect(data.closed.sort()).toEqual(["balances", "orders"]);
  });
  it("starts nothing again when nothing was waiting for the key", () => {
    mount();
    data.opened = [];
    act(() => keyOpened());
    expect(data.opened).toEqual([]);
  });
  it.each(["another key is chosen", "the account's page is gone"])("is no longer asked for when %s", (how) => {
    const view = mount();
    act(() => data.balances!(locked()));
    if (how.startsWith("another")) { data.key = "other"; view.again(); } else view.unmount();
    expect(isLockedOut()).toBe(false);
  });
});
