import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Balance } from "@orderbook/core/utils/orderbookService/types";
import { QUERY_KEYS } from "../constants";
import { useOnTheWay } from "./useOnTheWay";
import { refreshFunds } from "./venueQueries";

const mock = vi.hoisted(() => ({ main: "5Main", trade: "5Trade", deposits: vi.fn(), withdrawals: vi.fn() }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main, tradeAddress: mock.trade } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main, tradeAddress: mock.trade } }) }));
vi.mock("./venueQueries", async actual => ({ ...(await actual<typeof import("./venueQueries")>()),
  useTrader: () => ({ mainAddress: mock.main, tradeAddress: mock.trade, pair: () => undefined }) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: () => mock }) }));
const asset = { id: "local:7", ticker: "USDT", name: "USDT", decimal: 6 };
const row = (status: string, amountText = "30") => ({ status, amountText, asset, amount: 30, timestamp: new Date(NaN) });
const waiting = "PENDING: the venue has not applied it yet";
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const held = (freeText: string, reservedText = "0") => [{ asset, free: 0, freeText, reserved: 0, reservedText }] as unknown as Balance[];
const open = (scope: Parameters<typeof useOnTheWay>[0], balances?: Balance[]) =>
  renderHook(({ balances }) => useOnTheWay(scope, balances), { wrapper, initialProps: { balances } });
beforeEach(() => { mock.trade = "5Trade"; mock.deposits.mockReset().mockResolvedValue([row(waiting)]); mock.withdrawals.mockReset().mockResolvedValue([row("READY: slow lane", "4")]);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); });
afterEach(() => { client.clear(); vi.useRealTimers(); });

it("reads nothing unless it is asked to", () => {
  expect(open("none").result.current).toMatchObject({ toExchange: null, toWallet: null });
  expect(mock.deposits).not.toHaveBeenCalled(); expect(mock.withdrawals).not.toHaveBeenCalled();
});
it("reads deposits without a session, and sends only when they are shown", async () => {
  const trade = open("deposits");
  await waitFor(() => expect(trade.result.current.toExchange).toEqual(new Map([["local:7", "30"]])));
  expect(trade.result.current.toWallet).toBeNull(); expect(mock.withdrawals).not.toHaveBeenCalled();
  const funds = open("all");
  await waitFor(() => expect(funds.result.current.toWallet).toEqual(new Map([["local:7", "4"]])));
});
it("does not know what is on the way after a failed or an old read", async () => {
  mock.deposits.mockRejectedValue(Error("offline"));
  const failed = open("deposits");
  await waitFor(() => expect(mock.deposits).toHaveBeenCalled());
  expect(failed.result.current.toExchange).toBeNull();
  client.setQueryData(QUERY_KEYS.transactions("5Main", "WITHDRAW"), { data: [row("READY: x")], nextToken: null, checkedAt: Date.now() - 120_000 });
  mock.withdrawals.mockReturnValue(new Promise(() => undefined));
  expect(open("all").result.current.toWallet).toBeNull();
});
it("forgets what was on the way when the next read fails", async () => {
  const view = open("deposits");
  await waitFor(() => expect(view.result.current.toExchange?.size).toBe(1));
  mock.deposits.mockRejectedValue(Error("offline"));
  await act(async () => { await client.refetchQueries({ queryKey: QUERY_KEYS.transactions("5Main", "DEPOSIT") }); });
  await waitFor(() => expect(view.result.current.toExchange).toBeNull());
});
it("does not trust a reading from before a transfer", async () => {
  const view = open("deposits");
  await waitFor(() => expect(view.result.current.toExchange?.size).toBe(1));
  mock.deposits.mockReturnValue(new Promise(() => undefined));
  await act(async () => { void refreshFunds(client); });
  await waitFor(() => expect(view.result.current).toMatchObject({ toExchange: null, reading: true }));
});
it("does not count a deposit twice when the balance already holds it", async () => {
  const view = open("deposits", held("20"));
  await waitFor(() => expect(view.result.current.toExchange).toEqual(new Map([["local:7", "30"]])));
  // Coins that move into a waiting trade are the same coins.
  view.rerender({ balances: held("0", "20") });
  expect(view.result.current.toExchange?.size).toBe(1); expect(mock.deposits).toHaveBeenCalledTimes(1);
  let finish!: (rows: unknown[]) => void;
  mock.deposits.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  view.rerender({ balances: held("20", "0") });
  expect(view.result.current.toExchange?.size).toBe(1); expect(mock.deposits).toHaveBeenCalledTimes(1);
  view.rerender({ balances: held("30", "20") });
  expect(view.result.current.toExchange).toBeNull();
  await waitFor(() => expect(mock.deposits).toHaveBeenCalledTimes(2));
  expect(view.result.current.reading).toBe(true);
  await act(async () => finish([row("CONFIRMED")]));
  await waitFor(() => expect(view.result.current.toExchange).toEqual(new Map()));
  view.rerender({ balances: held("80", "20") });
  expect(view.result.current.toExchange).toEqual(new Map()); expect(mock.deposits).toHaveBeenCalledTimes(2);
});
it("reads the deposits again when the balance is known only after them", async () => {
  const view = open("deposits");
  await waitFor(() => expect(view.result.current.toExchange?.size).toBe(1));
  view.rerender({ balances: held("30") });
  await waitFor(() => expect(mock.deposits).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(view.result.current.toExchange?.size).toBe(1));
  expect(mock.deposits).toHaveBeenCalledTimes(2);
});
it("reads both balances again when coins arrive, and not when nothing changed", async () => {
  const refresh = vi.spyOn(client, "invalidateQueries");
  const view = open("deposits");
  await waitFor(() => expect(view.result.current.toExchange?.size).toBe(1));
  await act(async () => { await client.refetchQueries({ queryKey: QUERY_KEYS.transactions("5Main", "DEPOSIT") }); });
  expect(refresh).not.toHaveBeenCalled();
  mock.deposits.mockResolvedValue([row("CONFIRMED")]);
  await act(async () => { await client.refetchQueries({ queryKey: QUERY_KEYS.transactions("5Main", "DEPOSIT") }); });
  await waitFor(() => expect(view.result.current.toExchange).toEqual(new Map()));
  const keys = refresh.mock.calls.map(([filter]) => filter?.queryKey);
  expect(keys).toEqual(expect.arrayContaining([QUERY_KEYS.tradingBalances("5Main"), QUERY_KEYS.onChainBalances("5Main")]));
});
