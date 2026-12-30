import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import { Home } from "./Home";

const pair = (id: string, name: string, last: string | null) => ({
  id, name, last, baseAsset: { ticker: "Unit" }, quoteAsset: { ticker: name.split("/")[1] },
});
const markets = { list: [pair("native-local:7", "Unit/VQ", "9007199254740993.0000001"), pair("native-local:9", "Unit/NEW", null)], loading: false, isError: false, tickerLoading: false };
const wallet = { mainAddress: "", tradeAddress: "" };
const balances = { assetsState: "ready", walletBalanceState: "ready", tradingBalanceState: "ready",
  balances: [{ asset: { id: "native", ticker: "UNIT", name: "Unit", decimal: 19 }, walletTotalText: "9007199254740993.1" as string | undefined, onChainBalance: "9007199254740993.1", freeText: "0", reservedText: "0.0000000000000000001" }] };
const orders = { openOrders: [{ orderId: "9", side: "Bid", quantity: "3.01", market: { name: "UNIT/VQ" } }], isLoading: false, isError: false };
const move = (status: string, ticker: string) => ({ status, asset: { ticker }, amountText: "91.000000000000000001" });
const txs = { deposits: [move("PENDING", "ADD"), move("CONFIRMED", "DONEADD")],
  allWithdrawals: [move("READY: slow lane", "SEND"), move("DISPUTED: dispute", "HELD"), move("REVOKED: revoked", "STOP"), move("NEW_STATE", "MYSTERY"), move("CLAIMED", "PAID"), move("RETURNED: back", "BACK"), move("FAILED", "FAILED")],
  isDepositError: false, isWithdrawError: false, isDepositLoading: false, isWithdrawLoading: false };
const privateReads = vi.fn();
const send = vi.fn();
const savedSends = { attempts: [] as { state: string; nonce: number }[], reading: false, readFailed: false };
const saved = { deposit: false, order: false };
vi.mock("@orderbook/core/hooks", () => ({
  useWithdraw: (enabled = false) => {
    privateReads();
    return { ...(enabled ? savedSends : {}), mutateAsync: send };
  },
  useMarkets: () => markets, useFunds: () => { privateReads(); return balances; },
  useTransactions: () => { privateReads(); return txs; }, useOpenOrders: () => { privateReads(); return orders; },
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: wallet }) }));
vi.mock("@orderbook/core/hooks/useOrderRecovery", () => ({ useOrderRecovery: () => ({ attempt: saved.order ? { state: "pending" } : null }) }));
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: saved.deposit ? { outcome: { state: "unknown" } } : null }) }));
const orig = structuredClone({ markets, balances, orders, txs });
beforeEach(() => {
  Object.assign(savedSends, { attempts: [], reading: false, readFailed: false });
  send.mockClear();
  Object.assign(wallet, { mainAddress: "", tradeAddress: "" }); Object.assign(saved, { deposit: false, order: false });
  Object.assign(markets, structuredClone(orig.markets)); Object.assign(balances, structuredClone(orig.balances));
  Object.assign(orders, structuredClone(orig.orders)); Object.assign(txs, structuredClone(orig.txs)); privateReads.mockClear();
});
const ui = () => <MemoryRouter><Home /></MemoryRouter>;
const section = (name: string) => within(screen.getByRole("region", { name }));
const connect = () => Object.assign(wallet, { mainAddress: "main", tradeAddress: "key" });

it("shows public prices and opens Simple Buy for the selected pair only", async () => {
  const view = render(ui());
  expect(screen.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  const prices = section("Prices");
  expect(prices.getByText("9007199254740993.0000001")).toBeVisible();
  expect(prices.getByText("Not known")).toBeVisible();
  expect(prices.getByRole("link", { name: "Unit/NEW" })).toHaveAttribute("href", "/trading/native-local%3A9");
  const buy = section("Buy coins");
  expect(buy.queryByRole("link")).toBeNull();
  await userEvent.selectOptions(buy.getByRole("combobox", { name: "Market" }), "native-local:9");
  expect(buy.getByRole("link", { name: "Buy Unit" })).toHaveAttribute("href", "/trading/native-local%3A9?view=simple");
  for (const link of screen.getAllByRole("link")) expect.soft(link).toHaveClass("text-text", "underline", "trade-focus");
  markets.list.pop();
  view.rerender(ui());
  expect(buy.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("region", { name: "Your coins" })).toBeNull();
  expect(privateReads).not.toHaveBeenCalled();
});

it("distinguishes a pending, failed, empty and unpriced public market list", () => {
  markets.loading = true;
  const view = render(ui());
  expect(section("Prices").getByRole("status")).toHaveTextContent("Loading");
  markets.isError = true; view.rerender(ui());
  expect(section("Prices").getByRole("alert")).toBeVisible();
  expect(section("Prices").queryByRole("link")).toBeNull();
  expect(section("Buy coins").queryByRole("combobox")).toBeNull();
  Object.assign(markets, { list: [], isError: false, loading: false }); view.rerender(ui());
  expect(section("Prices").getByText("No markets to show yet.")).toBeVisible();
  Object.assign(markets, { list: [pair("a", "Unit/VQ", "0"), pair("b", "Unit/NEW", null)], tickerLoading: true }); view.rerender(ui());
  expect(section("Prices").getByText("0")).toBeVisible();
  expect(section("Prices").getByText("Loading price...")).toBeVisible();
});

it("keeps wallet, ready and held amounts exact and links unresolved activity to the right History tab", () => {
  connect(); render(ui());
  const coins = section("Your coins");
  for (const value of ["9007199254740993.1", "0", "0.0000000000000000001"]) expect(coins.getByText(value)).toBeVisible();
  const activity = section("In progress");
  expect(activity.getByRole("link", { name: /UNIT\/VQ/ })).toHaveAttribute("href", "/wallet/activity?tab=open");
  expect(activity.getByRole("link", { name: /91\.000000000000000001 ADD/ })).toHaveAttribute("href", "/wallet/activity?tab=deposits");
  expect(activity.getByRole("link", { name: /91\.000000000000000001 SEND/ })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
  for (const kind of ["adding", "ready", "held", "revoked", "unknown"] as const) expect(activity.getByText(TRANSFER_STATUS[kind])).toBeVisible();
  expect(activity.getByRole("link", { name: /91\.000000000000000001 BACK/ })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
  for (const ticker of ["DONEADD", "FAILED"]) expect(activity.queryByText(new RegExp(ticker))).toBeNull();
});

it("keeps failed sources unknown while independent successful reads stay visible", () => {
  connect(); balances.tradingBalanceState = "failed"; txs.isWithdrawError = true; orders.isError = true;
  const view = render(ui());
  const coins = section("Your coins"); const activity = section("In progress");
  expect(coins.getByText("9007199254740993.1")).toBeVisible();
  expect(coins.queryByText("0")).toBeNull();
  expect(coins.getByRole("alert")).toBeVisible();
  expect(activity.getByRole("link", { name: /91.*ADD/ })).toBeVisible();
  expect(activity.queryByText(TRANSFER_STATUS.ready)).toBeNull();
  expect(activity.queryByRole("link", { name: /UNIT\/VQ/ })).toBeNull();
  expect(activity.getAllByRole("alert").length).toBeGreaterThan(0);
  Object.assign(txs, { isWithdrawError: false, isWithdrawLoading: true }); view.rerender(ui());
  expect(activity.getByText("Checking sends...")).toBeVisible();
  expect(activity.getByRole("link", { name: /91.*ADD/ })).toBeVisible();
});

it("offers device setup for unavailable private reads and shows only confirmed empty lists", () => {
  wallet.mainAddress = "main"; txs.deposits = []; const view = render(ui());
  expect(section("Your coins").getByRole("link", { name: "This device" })).toHaveAttribute("href", "/wallet/accounts");
  expect(section("Your coins").getByRole("link", { name: "This device" })).toHaveClass("text-text", "underline", "trade-focus");
  expect(section("Your coins").getByText("9007199254740993.1")).toBeVisible();
  expect(section("In progress").queryByText("No waiting trades.")).toBeNull();
  expect(section("In progress").queryByRole("link", { name: /UNIT\/VQ/ })).toBeNull();
  expect(section("In progress").queryByText(TRANSFER_STATUS.ready)).toBeNull();
  connect(); txs.allWithdrawals = []; orders.openOrders = []; view.rerender(ui());
  for (const label of ["No waiting trades.", "No adds in progress.", "No sends in progress."]) expect(section("In progress").getByText(label)).toBeVisible();
  Object.assign(saved, { deposit: true, order: true }); view.rerender(ui());
  expect(section("In progress").getByRole("link", { name: "Check your last trade" })).toHaveAttribute("href", "/wallet/activity?tab=orders&check=trade");
  expect(section("In progress").getByRole("link", { name: "Check your last add" })).toHaveAttribute("href", "/wallet/transfer?direction=to-trading");
});

it.each([true, false])("recovers unresolved local sends after reload with a trading key %s", (hasKey) => {
  connect();
  if (!hasKey) wallet.tradeAddress = "";
  txs.allWithdrawals = [];
  savedSends.attempts = [{ state: "pending", nonce: 10 }, { state: "pending", nonce: 11 }];
  const first = render(ui());
  first.unmount();
  render(ui());
  const activity = section("In progress");
  expect(activity.queryByText("No sends in progress.")).toBeNull();
  expect(activity.getByRole("link", { name: /check.*saved send/i })).toHaveAttribute("href", "/wallet/send");
  expect(send).not.toHaveBeenCalled();
});

it.each(["reading", "readFailed"] as const)("withholds empty sends during a saved request %s", (state) => {
  connect();
  txs.allWithdrawals = [];
  savedSends[state] = true;
  const view = render(ui());
  const activity = section("In progress");
  expect(activity.queryByText("No sends in progress.")).toBeNull();
  expect(activity.getByText(state === "reading" ? "Checking saved requests..." :
    "We could not check saved requests on this device.")).toBeVisible();
  savedSends[state] = false;
  savedSends.attempts = [{ state: "refused", nonce: 12 }];
  view.rerender(ui());
  expect(activity.getByText("No sends in progress.")).toBeVisible();
});

it("keeps the saved check when the venue fails and drops stale data when the local read fails", () => {
  connect();
  txs.isWithdrawError = true;
  savedSends.attempts = [{ state: "pending", nonce: 13 }];
  const view = render(ui());
  const activity = section("In progress");
  expect(activity.getByText("We could not read your sends.")).toBeVisible();
  expect(activity.getByRole("link", { name: /check.*saved send/i })).toBeVisible();
  txs.isWithdrawError = false;
  savedSends.readFailed = true;
  view.rerender(ui());
  expect(activity.getByText("We could not check saved requests on this device.")).toBeVisible();
  expect(activity.queryByRole("link", { name: /check.*saved send/i })).toBeNull();
  expect(activity.getByRole("link", { name: /91.*SEND/ })).toBeVisible();
});

it("keeps one saved check alongside live sends and clears it only on journal resolution", () => {
  connect();
  txs.allWithdrawals = [move("PENDING", "SEND")];
  savedSends.attempts = [{ state: "pending", nonce: 12 }];
  const view = render(ui());
  const activity = section("In progress");
  expect(activity.getByRole("link", { name: /check.*saved send/i })).toBeVisible();
  expect(activity.getAllByRole("link", { name: /91.*SEND/ })).toHaveLength(1);
  savedSends.attempts = [{ state: "requested", nonce: 12 }];
  view.rerender(ui());
  expect(activity.queryByRole("link", { name: /check.*saved send/i })).toBeNull();
  expect(activity.getAllByRole("link", { name: /91.*SEND/ })).toHaveLength(1);
  expect(send).not.toHaveBeenCalled();
});

it("shows known holdings even when no trading pairs are listed", () => {
  connect(); markets.list = [];
  const view = render(ui());
  expect(section("Your coins").getByText("9007199254740993.1")).toBeInTheDocument();
  expect(section("Prices").getByText("No markets to show yet.")).toBeInTheDocument();
  balances.balances = []; balances.assetsState = "failed"; view.rerender(ui());
  expect(section("Your coins").getByRole("alert")).toHaveTextContent("We could not read your list of coins.");
  balances.assetsState = "loading"; view.rerender(ui());
  expect(section("Your coins").getByRole("status")).toHaveTextContent("Checking your coins...");
  balances.assetsState = "ready"; view.rerender(ui());
  expect(section("Your coins").getByText(/No coins yet/)).toBeVisible();
});

it.each(["EXPIRED: claims closed", "RETURNED: credited back to your trading balance"])(
  "links an expired send with an unconfirmed return from In progress to History (%s)",
  status => {
    connect();
    txs.allWithdrawals = [move(status, "SEND")];
    render(ui());
    const activity = section("In progress");
    expect(activity.getByRole("link", { name: /91\.000000000000000001 SEND/ }))
      .toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
    expect(activity.getByText("Time to collect has run out. The coins go back to your balance on the exchange. Check Funds.")).toBeVisible();
  },
);

it("keeps a live collection accessible from Home while a wallet payment is unconfirmed", () => {
  connect();
  txs.allWithdrawals = [move("CLAIMED", "PAID")];
  render(ui());
  const activity = section("In progress");
  expect(activity.getByRole("link", { name: /91\.000000000000000001 PAID/ })).toHaveAttribute("href", "/wallet/activity?tab=withdrawals");
  expect(activity.getByText("A collection was seen. The wallet payment still needs a check.")).toBeVisible();
});

it.each(["wallet", "exchange"])("names a silent %s source on Home and preserves the independent read", source => {
  connect();
  if (source === "wallet") balances.walletBalanceState = "stale";
  else balances.tradingBalanceState = "stale";
  render(ui());
  const coins = section("Your coins");
  expect(coins.getByText(source === "wallet" ? "Your wallet balance is out of date." : "Your exchange balance is out of date.")).toBeVisible();
  expect(coins.getByText(source === "wallet" ? "0" : "9007199254740993.1")).toBeVisible();
  expect(coins.queryByText(source === "wallet" ? "9007199254740993.1" : "0")).toBeNull();
});

it.each([["14.000000000000000001", "14.000000000000000001"], [undefined, "Not known"], ["-1", "Not known"]] as const)(
  "shows the measured native wallet total on Home even when only part is unlocked (%s)", (total, display) => {
    connect();
    balances.balances[0].walletTotalText = total;
    balances.balances[0].onChainBalance = "4";
    render(ui());
    const coins = section("Your coins");
    expect(coins.getByText("In your wallet").nextElementSibling).toHaveTextContent(display);
    expect(coins.queryByText("4")).toBeNull();
  },
);
