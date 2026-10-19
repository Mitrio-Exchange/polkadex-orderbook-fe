import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { VenueError, type VenueErrorKind } from "@/venue/errors";

import { QUERY_KEYS } from "../constants";

// The hook's own dependencies; the functions under test use neither.
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: {} }) }));

const { refreshAfterWrite, retryRead, within } = await import("./venueQueries");

const of = (kind: VenueErrorKind) => new VenueError({ kind, message: kind });

describe("retryRead (venue api.md §13)", () => {
  it("repeats what clears by itself, three times at most", () => {
    expect(retryRead(0, of("network"))).toBe(true);
    expect(retryRead(2, of("rate_limited"))).toBe(true);
    expect(retryRead(3, of("network"))).toBe(false);
  });

  it("does not repeat a locked key, a refusal or a missing trading key", () => {
    for (const kind of ["locked", "invalid", "wrong_account", "unregistered_proxy"] as const) {
      expect(retryRead(0, of(kind))).toBe(false);
    }
  });
});

describe("refreshAfterWrite", () => {
  it("leaves the account's reads and the book stale, and nothing else", async () => {
    const client = new QueryClient();
    const keys = {
      open: QUERY_KEYS.openOrders("5Trade"),
      orders: QUERY_KEYS.orderHistory(new Date(0), new Date(1), "5Trade", 15),
      trades: QUERY_KEYS.tradeHistory(new Date(0), new Date(1), "5Trade", 15),
      balances: QUERY_KEYS.tradingBalances("5Main"),
      book: QUERY_KEYS.orderBook("native-local:7"),
      tickers: QUERY_KEYS.tickers(),
      chain: QUERY_KEYS.onChainBalances("5Main"),
    };
    for (const key of Object.values(keys)) client.setQueryData(key, []);
    await refreshAfterWrite(client);
    const stale = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
    expect([keys.open, keys.orders, keys.trades, keys.balances, keys.book].map(stale)).toEqual([true, true, true, true, true]);
    expect([keys.tickers, keys.chain].map(stale)).toEqual([false, false]);
  });
});

describe("within", () => {
  it("keeps the rows dated inside the range, both ends included", () => {
    const at = (ms: number) => ({ timestamp: new Date(ms) });
    const rows = [at(9), at(10), at(15), at(20), at(21), at(Number.NaN)];
    expect(within(rows, new Date(10), new Date(20)).map((r) => r.timestamp.getTime())).toEqual([10, 15, 20]);
  });
});
