import { TERMINAL } from "@/copy/terminal";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { ADVANCED_ORDER } from "@/copy/advancedOrder";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { refusal, rejection } from "@/venue/errors";

import { QUERY_KEYS } from "../constants";

/*
 * The three order writes on the venue: what each sends, what it says, and that
 * none of them reads the account again - the account streams carry every write,
 * a bulk cancel's too since pallet spec §18.14 ruling 67.
 */
// useCreateOrder sends through the service's trade(): place, and what the order did from its reply.
const trade = vi.fn();
const cancel = vi.fn();
const cancelAll = vi.fn();
const toast = { onHandleError: vi.fn(), onHandleAlert: vi.fn(), onHandleInfo: vi.fn(), onPushNotification: vi.fn() };
let infoAvailable = true;
const TRADER = { mainAddress: "5Main", tradeAddress: "5Trade", pair: () => undefined };

vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: TRADER }) }));
vi.mock("../providers/public/settings", () => ({ useSettingsProvider: () => ({ ...toast, onHandleInfo: infoAvailable ? toast.onHandleInfo : undefined }) }));
vi.mock("./venueQueries", async (actual) => ({
  ...(await actual<typeof import("./venueQueries")>()),
  useTrader: () => TRADER,
}));
vi.mock("../utils/orderbookService/venue/service", async actual => ({
  ...await actual<typeof import("../utils/orderbookService/venue/service")>(),
  venueService: () => ({ account: () => ({ trade, cancel, cancelAll }) }),
}));

const { useCreateOrder } = await import("./useCreateOrder");
const { useCancelOrder } = await import("./useCancelOrder");
const { useCancelAllOrders } = await import("./useCancelAllOrders");

const MARKET = {
  id: "native-local:7",
  name: "Unit/VQ",
  baseAsset: { id: "native", ticker: "Unit", name: "Unit", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 },
  minPrice: 0.001,
  minQty: 0.001,
  maxVolume: Number.POSITIVE_INFINITY,
  minVolume: 0.000001,
  basePrecision: 3,
  quotePrecision: 3,
  price_tick_size: 0.001,
  qty_step_size: 0.001,
};

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const stale = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
const reply = { seq: 61, logged: true, rejected: null, outcome: [] };
const closed = (id: number) => ({ closed: id, reason: "Cancelled" });
const rested = { orderId: 61, base: "0", quote: "0", fee: "0", feeIn: "base", outcome: "resting", restingBase: "0.002" };

beforeEach(() => {
  infoAvailable = true;
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  client.setQueryData(QUERY_KEYS.openOrders("5Trade"), []);
  client.setQueryData(QUERY_KEYS.tickers(), []);
});

describe("useCreateOrder", () => {
  it("passes the live approval check through to the signing service", async () => {
    trade.mockResolvedValue(rested);
    const approvalValid = () => false;
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(() => result.current.mutateAsync({ symbol: ["native", "local:7"], side: "Bid", price: "1.5",
      orderType: "LIMIT", amount: "2", market: MARKET, approvalValid }));
    expect(trade).toHaveBeenCalledWith(expect.objectContaining({ approvalValid }));
  });
  it("keeps an exact Advanced quantity through the service and notification", async () => {
    trade.mockResolvedValue(rested);
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    const amount = "9007199254740993.000001";
    await act(() => result.current.mutateAsync({ symbol: ["native", "local:7"], side: "Bid", price: "1.5", orderType: "LIMIT", amount, market: MARKET }));
    expect(trade).toHaveBeenCalledWith({ market: MARKET, side: "Bid", type: "LIMIT", price: "1.5", amount });
    expect(toast.onPushNotification).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining(amount) }));
  });
  it("sends the form's order to the venue and says it was placed", async () => {
    trade.mockResolvedValue(rested);
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(() =>
      result.current.mutateAsync({ symbol: ["native", "local:7"], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 0.002, market: MARKET })
    );
    expect(trade).toHaveBeenCalledWith({ market: MARKET, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 });
    expect(toast.onHandleAlert).toHaveBeenCalledWith(ORDER_OPTIONS.result.resting);
    // The notice links to the open orders it now sits in.
    expect(toast.onPushNotification).toHaveBeenCalledWith(expect.objectContaining({ href: historyLink(HISTORY_TAB.open) }));
    expect(stale(QUERY_KEYS.openOrders("5Trade"))).toBe(false);
    expect(stale(QUERY_KEYS.tickers())).toBe(false);
  });

  it.each(["all", "part", "none", "unknown"] as const)("says what an order that does not rest did, in the toast and the notice: %s", async (outcome) => {
    trade.mockResolvedValue({ ...rested, outcome, restingBase: undefined });
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(() =>
      result.current.mutateAsync({ symbol: [], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 0.002, market: MARKET, tif: "ioc" })
    );
    expect(trade).toHaveBeenCalledWith(expect.objectContaining({ tif: "ioc" }));
    const informational = outcome === "none" || outcome === "unknown";
    const expectedToast = informational ? toast.onHandleInfo : toast.onHandleAlert;
    const otherToast = informational ? toast.onHandleAlert : toast.onHandleInfo;
    expect(expectedToast).toHaveBeenCalledWith(ORDER_OPTIONS.result[outcome]);
    expect(otherToast).not.toHaveBeenCalled();
    // Review of #44: the notice said "Order Placed" with a link to open orders after the toast
    // said nothing traded. It now says what the toast says and links to order history.
    const notice = toast.onPushNotification.mock.calls[0][0];
    expect(notice.message).toContain(ORDER_OPTIONS.result[outcome]);
    expect(notice.message).not.toMatch(/placed/i);
    expect(notice.href).toBe(historyLink(HISTORY_TAB.orders));
  });

  it("keeps the history notice when the host has no information toast", async () => {
    infoAvailable = false;
    trade.mockResolvedValue({ ...rested, outcome: "none", restingBase: undefined });
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(() => result.current.mutateAsync({
      symbol: [], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 0.002, market: MARKET, tif: "ioc",
    }));
    expect(toast.onHandleAlert).not.toHaveBeenCalled();
    expect(toast.onPushNotification).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining(ORDER_OPTIONS.result.none), href: historyLink(HISTORY_TAB.orders),
    }));
  });

  it("says a resting order that already traded some is part done, the rest waiting", async () => {
    trade.mockResolvedValue({ ...rested, base: "0.001", quote: "0.0015", restingBase: "0.001" });
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(() =>
      result.current.mutateAsync({ symbol: [], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 0.002, market: MARKET })
    );
    expect(toast.onHandleAlert).toHaveBeenCalledWith(ORDER_OPTIONS.result.restingPart);
    expect(toast.onPushNotification).toHaveBeenCalledWith(expect.objectContaining({ href: historyLink(HISTORY_TAB.open) }));
  });

  it.each([
    ["InsufficientFunds", {}, /reduce the amount/i],
    ["PostOnlyWouldCross", { postOnly: true }, /change the (limit )?price/i],
    ["FillOrKillUnfillable", { tif: "fok" }, /smaller amount/i],
    ["AlreadyExpired", { expiresAtMs: 1 }, /choose a later (expiry )?time/i],
  ] as const)("gives a next step for the confirmed Advanced refusal %s", async (reason, options, remedy) => {
    const refused = rejection(reason, "POST /v1/orders");
    trade.mockRejectedValueOnce(refused);
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({
        symbol: [], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 1, market: MARKET, ...options,
      })).rejects.toBe(refused);
    });
    expect(toast.onHandleError).toHaveBeenCalledWith(expect.stringMatching(remedy));
    expect(toast.onHandleError).toHaveBeenCalledWith(ADVANCED_ORDER.refused[reason]);
    expect(toast.onHandleAlert).not.toHaveBeenCalled();
    expect(toast.onPushNotification).not.toHaveBeenCalled();
    expect(trade).toHaveBeenCalledTimes(1);
  });

  it("keeps a lost Advanced reply unknown even when the error text resembles a refusal", async () => {
    const lost = new TypeError("InsufficientFunds");
    trade.mockRejectedValueOnce(lost);
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({
        symbol: [], side: "Bid", price: "1.5", orderType: "LIMIT", amount: 1, market: MARKET,
      })).rejects.toBe(lost);
    });
    expect(toast.onHandleError).toHaveBeenCalledWith(SIMPLE_TRADE.unknownResult);
    expect(trade).toHaveBeenCalledTimes(1);
    expect(toast.onPushNotification).not.toHaveBeenCalled();
  });

  it("reports a refused order in the deck's words, never the venue's sentence, and never as placed", async () => {
    // The real shape: a logged rejection carries the core's reason and the venue's own sentence.
    const refused = rejection("InsufficientFunds", "POST /v1/orders");
    trade.mockRejectedValue(refused);
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ symbol: [], side: "Ask", price: "0", orderType: "MARKET", amount: 1, market: MARKET })
      ).rejects.toBe(refused);
    });
    expect(toast.onHandleError).toHaveBeenCalledWith(ADVANCED_ORDER.refused.InsufficientFunds);
    expect(toast.onHandleError).not.toHaveBeenCalledWith(refused.message);
    expect(toast.onHandleAlert).not.toHaveBeenCalled();
    expect(stale(QUERY_KEYS.openOrders("5Trade"))).toBe(false);
  });
});

describe("useCancelOrder and useCancelAllOrders", () => {
  it("cancel an order by its id, and one market's orders by its id", async () => {
    cancel.mockResolvedValue(reply);
    cancelAll.mockResolvedValue({ ...reply, outcome: [closed(11), closed(12), { bulk_cancelled: 2, market: "native_local:7" }] });
    const one = renderHook(() => useCancelOrder(), { wrapper });
    await act(() => one.result.current.mutateAsync({ orderId: "61", base: "native", quote: "local:7" }));
    expect(cancel).toHaveBeenCalledWith("61");
    expect(toast.onHandleAlert).toHaveBeenCalledWith("Order cancelled: 61");

    const all = renderHook(() => useCancelAllOrders(), { wrapper });
    await act(() => all.result.current.mutateAsync({ market: "native-local:7" }));
    expect(cancelAll).toHaveBeenCalledWith("native-local:7");
    expect(toast.onHandleAlert).toHaveBeenCalledWith("Orders cancelled: 2.");
    expect(stale(QUERY_KEYS.openOrders("5Trade"))).toBe(false);
  });
});

it("uses the account-wide operation only on explicit request and reports the actual venue count", async () => {
  const all = renderHook(() => useCancelAllOrders(), { wrapper });
  for (const count of [1, 0, 3]) {
    cancelAll.mockResolvedValue({ ...reply, outcome: [...Array.from({ length: count }, (_, i) => closed(i + 1)), { bulk_cancelled: count, market: null }] });
    let result;
    await act(async () => { result = await all.result.current.mutateAsync({ allMarkets: true }); });
    expect(cancelAll).toHaveBeenLastCalledWith(undefined);
    expect(result).toBe(count);
    expect(toast.onHandleAlert).toHaveBeenCalledWith("Orders cancelled: " + count + ".");
  }
  for (const outcome of [[], [{ bulk_cancelled: 2, market: "native_local:7" }]]) {
    cancelAll.mockResolvedValue({ ...reply, outcome });
    await act(async () => { expect(await all.result.current.mutateAsync({ allMarkets: true })).toBeNull(); });
    expect(toast.onHandleInfo).toHaveBeenCalledWith("Check your waiting orders. The cancelled count is unknown.");
  }
  cancelAll.mockClear();
  await act(async () => { await expect(all.result.current.mutateAsync({ market: "" })).rejects.toThrow(); });
  expect(cancelAll).not.toHaveBeenCalled();
});

it.each([{ market: "native-local:7" }, { allMarkets: true as const }])("keeps a lost bulk reply unknown for %j", async scope => {
  const lost = new TypeError("Rejected: bad_nonce at DELETE /v1/orders");
  cancelAll.mockRejectedValueOnce(lost);
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync(scope)).rejects.toBe(lost); });
  expect(toast.onHandleError).toHaveBeenCalledWith(TERMINAL.unchecked);
  expect(toast.onHandleAlert).not.toHaveBeenCalled();
  expect(cancelAll).toHaveBeenCalledTimes(1);
});

it("does not send a cancellation for a mixed market and account-wide scope", async () => {
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  const scope = { market: MARKET.id, allMarkets: true as const };
  await act(async () => { await expect(result.current.mutateAsync(scope)).rejects.toThrow(TERMINAL.chooseMarket); });
  expect(cancelAll).not.toHaveBeenCalled();
  expect(toast.onHandleError).toHaveBeenCalledWith(TERMINAL.chooseMarket);
});

it.each([{ market: "native-local:7" }, { allMarkets: true as const }])("keeps inconsistent bulk counts unknown for %j", async scope => {
  const market = "market" in scope ? "native_local:7" : null;
  const effect = { bulk_cancelled: 2, market };
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  const outcome = [closed(11), closed(12), effect];
  for (const response of [
    { ...reply, logged: false, outcome },
    { ...reply, rejected: "OutOfScopeMarket", outcome },
    { ...reply, seq: 12, outcome },
    { ...reply, seq: Number.MAX_SAFE_INTEGER + 1, outcome },
    { ...reply, outcome: [closed(11.5), closed(12), effect] },
    { ...reply, outcome: [effect] },
    { ...reply, outcome: [closed(11), closed(11), effect] },
    { ...reply, outcome: [closed(0), closed(12), effect] },
    { ...reply, outcome: [closed(11), { closed: 12, reason: "Expired" }, effect] },
    { ...reply, outcome: [closed(11), closed(12), { ...effect, market: "native_local:9" }] },
    { ...reply, outcome: [closed(11), closed(12), { ...effect, bulk_cancelled: 1 }] },
    { ...reply, outcome: [effect, { ...effect, bulk_cancelled: 5 }] },
    { ...reply, outcome: [effect, { rejected: "ProxyExpired", seq: reply.seq }] },
  ]) {
    cancelAll.mockResolvedValueOnce(response);
    await act(async () => { expect.soft(await result.current.mutateAsync(scope)).toBeNull(); });
    expect.soft(toast.onHandleInfo).toHaveBeenLastCalledWith(TERMINAL.unchecked);
    expect.soft(toast.onHandleAlert).not.toHaveBeenCalled();
  }
  expect(cancelAll).toHaveBeenCalledTimes(13);
});

it("distinguishes a confirmed bulk refusal and gives a next step", async () => {
  const denied = rejection("OutOfScopeMarket", "DELETE /v1/orders");
  cancelAll.mockRejectedValueOnce(denied);
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync({ market: MARKET.id })).rejects.toBe(denied); });
  expect(toast.onHandleError).toHaveBeenCalledWith(expect.stringMatching(/refused.*check/i));
  expect(toast.onHandleError).not.toHaveBeenCalledWith(denied.message);
  expect(toast.onHandleAlert).not.toHaveBeenCalled();
  expect(cancelAll).toHaveBeenCalledTimes(1);
});

it.each([
  [refusal(403, { reason: "out_of_scope_market" }, "DELETE /v1/orders"), /refused.*check.*markets/i],
  [refusal(403, { error: "blocked" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(403, { reason: "forbidden", error: "blocked" }, "DELETE /v1/orders"), /refused.*check your waiting orders/i],
  [refusal(409, { reason: "bad_nonce", error: "the withdrawal is refused" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(503, { reason: "venue_stopped" }, "DELETE /v1/orders"), /exchange.*stopped.*check/i],
  [refusal(503, { reason: "awaiting_recovery" }, "DELETE /v1/orders"), /paused.*check/i],
  [refusal(403, { reason: "wrong_account" }, "DELETE /v1/orders"), /wrong wallet.*check/i],
  [rejection("ProxyExpired", "DELETE /v1/orders"), /time limit.*check/i],
  [rejection("OrderNotFound", "DELETE /v1/orders"), /count is unknown/i],
  [rejection("NotOrderOwner", "DELETE /v1/orders"), /count is unknown/i],
  [refusal(404, { reason: "no_such_order" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(429, { reason: "rate_limited" }, "DELETE /v1/orders"), /wait.*check.*waiting/i],
  [refusal(403, { reason: "bad_nonce" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(408, { error: "timeout" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(502, { reason: "bad_nonce" }, "DELETE /v1/orders"), /count is unknown/i],
  [refusal(502, { error: "lost" }, "DELETE /v1/orders"), /count is unknown/i],
] as const)("uses the typed bulk outcome for %s", async (error, expected) => {
  cancelAll.mockRejectedValueOnce(error);
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync({ allMarkets: true })).rejects.toBe(error); });
  expect(toast.onHandleError).toHaveBeenCalledWith(expect.stringMatching(expected));
});

it("reports invalid counts without an information toast and preserves local market validation", async () => {
  infoAvailable = false;
  cancelAll.mockResolvedValueOnce({ ...reply, outcome: [{ bulk_cancelled: -1, market: null }] });
  const { result } = renderHook(() => useCancelAllOrders(), { wrapper });
  await act(async () => { expect(await result.current.mutateAsync({ allMarkets: true })).toBeNull(); });
  expect(toast.onHandleError).toHaveBeenCalledWith(TERMINAL.unchecked);
  expect(toast.onHandleAlert).not.toHaveBeenCalled();
  await act(async () => { await expect(result.current.mutateAsync({ market: " " })).rejects.toThrow(); });
  expect(toast.onHandleError).toHaveBeenLastCalledWith(TERMINAL.chooseMarket);
  expect(cancelAll).toHaveBeenCalledTimes(1);
});

it.each([
  [new Error("Rejected: no_such_order DELETE /v1/orders/61"), /could not be confirmed.*check.*waiting/i],
  [refusal(502, { reason: "bad_nonce" }, "DELETE /v1/orders/61"), /could not be confirmed.*check.*waiting/i],
  [refusal(404, { reason: "no_such_order" }, "DELETE /v1/orders/61"), /could not find.*check.*history/i],
  [rejection("OrderNotFound", "DELETE /v1/orders/61"), /could not find.*check.*history/i],
  [refusal(403, { reason: "out_of_scope_market" }, "DELETE /v1/orders/61"), /refused.*check.*markets/i],
] as const)("explains a single cancellation without retrying %s", async (error, expected) => {
  cancel.mockRejectedValueOnce(error);
  const { result } = renderHook(() => useCancelOrder(), { wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync({ orderId: "61", base: "native", quote: "local:7" })).rejects.toBe(error);
  });
  expect(toast.onHandleError).toHaveBeenCalledWith(expect.stringMatching(expected));
  expect(toast.onHandleError).not.toHaveBeenCalledWith(error.message);
  expect(toast.onHandleAlert).not.toHaveBeenCalled();
  expect(cancel).toHaveBeenCalledTimes(1);
});
