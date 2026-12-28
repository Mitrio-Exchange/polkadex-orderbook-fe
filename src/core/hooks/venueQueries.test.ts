import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { VenueError, type VenueErrorKind } from "@/venue/errors";

import { QUERY_KEYS } from "../constants";

// The hook's own dependencies; the functions under test use neither.
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: {} }) }));

const { historyRangePage, refreshFunds, retryRead, within } = await import("./venueQueries");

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

describe("refreshFunds", () => {
  it("leaves both balances and the account's transfers stale, and not its orders or the book", async () => {
    const client = new QueryClient();
    const keys = {
      balances: QUERY_KEYS.tradingBalances("5Main"),
      chain: QUERY_KEYS.onChainBalances("5Main"),
      open: QUERY_KEYS.openOrders("5Trade"),
      book: QUERY_KEYS.orderBook("native-local:7"),
    };
    for (const key of Object.values(keys)) client.setQueryData(key, []);
    await refreshFunds(client);
    const stale = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
    expect([keys.balances, keys.chain].map(stale)).toEqual([true, true]);
    expect([keys.open, keys.book].map(stale)).toEqual([false, false]);
  });
});

describe("within", () => {
  it("keeps the rows dated inside the range, both ends included", () => {
    const at = (ms: number) => ({ timestamp: new Date(ms) });
    const rows = [at(9), at(10), at(15), at(20), at(21), at(Number.NaN)];
    expect(within(rows, new Date(10), new Date(20)).map((r) => r.timestamp.getTime())).toEqual([10, 15, 20]);
  });
});

describe("dated records in the full exchange read", () => {
  it("keeps records without a date after the dated ones, and says that there are some", () => {
    const rows = [NaN, 15, 30].map(time => ({ timestamp: new Date(time) }));
    const page = historyRangePage(rows, new Date(10), new Date(20));
    expect(page.data).toEqual([rows[1], rows[0]]); expect(page.hasUndated).toBe(true);
    expect(historyRangePage([rows[1]], new Date(10), new Date(20)).hasUndated).toBe(false);
  });
  it.each([
    [[], null],
    [[NaN], null],
    [[NaN, 0], { earliest: new Date(0).toISOString(), latest: new Date(0).toISOString() }],
  ] as const)("reports observed bounds for %j", (times, expected) => {
    const rows = times.map(time => ({ timestamp: new Date(time) }));
    expect(historyRangePage(rows, new Date(10), new Date(20)).observedDates).toEqual(expected);
  });
});
