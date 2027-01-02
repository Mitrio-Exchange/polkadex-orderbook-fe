import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { WAITING_TRADES } from "@/copy/waitingTrades";
import { ADVANCED_TERMS } from "@/copy/advancedTerms";
import { AMOUNT_INPUT } from "@/copy/amountInput";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { LIST_STATE } from "@/copy/listState";
import { HISTORY } from "@/copy/history";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { SHELL } from "@/copy/shell";
import { TERMS } from "@/copy/terms";
import { TERMINAL } from "@/copy/terminal";
import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { DAY_FIGURES } from "@/copy/dayFigures";
import { ORDER_STATUS } from "@/copy/orderStatus";
import { TRADE } from "@/lib/routes/wallet";

import { Trade } from "./Trade";
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: "open", ready: true, checking: false, canSubmit: () => true, refresh: vi.fn(),
}) }));
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: ({ onEmpty }: { onEmpty?: () => void }) =>
  <button data-testid="trade-recovery" onClick={onEmpty}>Dismiss saved trade</button> }));

/*
 * The Pro terminal's book and open orders, as a trader reads them.
 *
 * Two defects found when the screens moved to the venue: the book showed the
 * twelve HIGHEST asks, lowest of them at the top, because useOrderbook lists
 * asks highest first and the panel cut the first twelve and reversed them; and
 * the open-orders Amount column read `qty ?? amount`, fields an order does not
 * have, so every amount showed 0.
 */
const MARKET = {
  id: "native-local:7",
  name: "Unit/VQ",
  baseAsset: { id: "native", ticker: "Unit", decimal: 0 },
  quoteAsset: { id: "local:7", ticker: "VQ", decimal: 0 },
  orderTerms: { lot: "1", tick: "1", minNotional: "1" },
  price_tick_size: 0.001,
  qty_step_size: 0.001,
};
// Twenty ask levels at 1..20, highest first, as useOrderbook gives them.
const ASKS = Array.from({ length: 20 }, (_, i) => [20 - i, 1]);
const ORDER = {
  orderId: "61",
  market: MARKET,
  side: "Bid",
  price: 0.5,
  quantity: "0.002",
  filledQuantity: "0",
  status: "OPEN",
};

const OTHER = { ...MARKET, id: "local:1-local:7", name: "Other/VQ", baseAsset: { id: "local:1", ticker: "Other", name: "Coastal coin" } };
const data = vi.hoisted(() => ({
  placing: false, markets: [] as unknown[],
  deepSnapshot: undefined as { asks: string[][]; bids: string[][] } | undefined,
  deepEmpty: false, deepRefreshing: false, retryDepth: vi.fn(), deepError: false, deepLoading: false, readFailed: false, bulk: vi.fn(), marketsError: false, toggle: vi.fn(), place: vi.fn(),
  tickerLoading: false,
  tickersRead: 2,
  trades: [] as unknown[],
  tradesPaused: false, tradesLoading: false, tradesFailed: false, tradesFetching: false, refreshTrades: vi.fn(),
  ordersPaused: false, mainAddress: "5Main",
  retryOrders: vi.fn(), cancelOne: vi.fn(), connect: vi.fn(),
  ordersLoading: false, orders: [] as unknown[],
}));
const reset = () => {
  data.placing = false;
  data.markets = [MARKET, OTHER];
  data.deepSnapshot = undefined;
  data.deepEmpty = data.deepRefreshing = false;
  data.ordersPaused = false;
  data.mainAddress = "5Main";
  data.retryOrders.mockReset().mockResolvedValue({});
  data.cancelOne.mockClear();
  data.connect.mockClear();
  data.ordersLoading = false;
  data.deepError = data.deepLoading = data.readFailed = false;
  data.retryDepth.mockReset().mockResolvedValue({});
  data.bulk.mockReset().mockResolvedValue(1);
  data.marketsError = false;
  data.tickerLoading = false;
  data.tickersRead = 2;
  data.trades = [];
  data.tradesPaused = data.tradesLoading = data.tradesFailed = data.tradesFetching = false;
  data.refreshTrades.mockReset();
  data.toggle.mockClear();
  data.orders = [ORDER];
};
reset();
beforeEach(reset);

vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({ list: data.markets, loading: false, isError: data.marketsError, tickerLoading: data.tickerLoading, tickersRead: data.tickersRead }),
  useOrderbook: () => ({ asks: ASKS, bids: [[0.4, 0.003]] }),
  useRecentTrades: () => ({
    list: data.trades, isPaused: data.tradesPaused, loading: data.tradesLoading, isError: data.tradesFailed,
    isFetching: data.tradesFetching, refetch: data.refreshTrades,
  }),
  useOpenOrders: () => ({ openOrders: data.orders, isLoading: data.ordersLoading, isError: data.readFailed, isPaused: data.ordersPaused, refetch: data.retryOrders }),
  useCreateOrder: () => ({ mutateAsync: data.place, isPending: data.placing }),
  useSimpleOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSimpleBook: () => {
    const readCurrent = () => ({ asks: ASKS.map(r => r.map(String)), bids: [["0.79", "1000"]] });
    return { levels: readCurrent(), readCurrent };
  },
  useBookLevels: () => ({ readCurrent: () => undefined, asks: [...ASKS.map(r => r.map(String)), ["9007199254740993.01", "1"]], bids: [["9007199254740993.01", "1"], ["9007199254740993.02", "2"]] }),
  useDepthBook: () => ({ data: data.deepSnapshot ?? (data.deepEmpty ? { asks: [], bids: [] } : { asks: [["1","4"],["3","2"]], bids: [["23","1"]] }), isError: data.deepError, isPending: data.deepLoading, isFetching: data.deepLoading || data.deepRefreshing, refetch: data.retryDepth }),
  useOrderHistory: () => ({orderHistory: [], isLoading: false, isError: false}),
  useTradeHistory: () => ({trades: [], isLoading: false, isError: false}),
  useFunds: () => ({ assetsState: "ready", walletBalanceState: "ready", tradingBalanceState: "ready",
    balances: [{ asset: { id: "local:7", ticker: "VQ", name: "Venue quote", decimal: 6 },
      freeText: "4.5", reservedText: "0.125", onChainBalance: "9" }] }),
  useCancelOrder: () => ({ mutateAsync: data.cancelOne, isPending: false }),
  useCancelAllOrders: () => ({ mutateAsync: data.bulk, isPending: false }),
}));
vi.mock("@/components/trading/PriceChart", () => ({ PriceChart: () => null }));
vi.mock("@/features/simpleTrade/RecentPrices", () => ({ RecentPrices: () => null }));
vi.mock("@/features/simpleTrade/WaitingTrades", () => ({ WaitingTrades: () => null }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { getPair: () => undefined } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ onUserFavoriteMarketPush: data.toggle, selectedAddresses: { mainAddress: data.mainAddress, tradeAddress: "5Trade" } }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ localTradingAccounts: [], selectedWallet: undefined }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: data.connect }),
}));

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}
const renderPro = async () => {
  render(
    <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
      <Routes>
        <Route path="/trading/:id" element={<><Trade /><Where /></>} />
      </Routes>
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole("button", { name: /advanced view/i }));
};

describe("the Pro terminal", () => {
  it("returns from saved trade dismissal to the market selector", async () => {
    await renderPro();
    screen.getByTestId("trade-recovery").focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveFocus();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("returns to the trade step guidance if dismissal finds a busy market selector", async () => {
    await renderPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "3");
    await userEvent.click(screen.getByRole("button", { name: "Use ask price 1 VQ" }));
    await userEvent.click(screen.getByRole("button", { name: "Buy Unit" }));
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toBeDisabled();
    screen.getByTestId("trade-recovery").focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("Finish or close this trade step to switch views.")).toHaveFocus();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps the same precise last price in the summary and Advanced book", async () => {
    data.markets = [{ ...MARKET, last: "9007199254740993.000001" }];
    await renderPro();
    expect(screen.getByText("Last").nextSibling?.textContent).toBe("9,007,199,254,740,993.000001");
    expect(screen.getAllByText("9,007,199,254,740,993.000001")).toHaveLength(2);
  });

  it("keeps a touch target for the Advanced action on both sides", async () => {
    await renderPro();
    expect(screen.getByRole("button", { name: "Buy Unit" })).toHaveClass("min-h-[44px]", "bg-up");
    await userEvent.click(screen.getByRole("button", { name: "Sell" }));
    expect(screen.getByRole("button", { name: "Sell Unit" })).toHaveClass("min-h-[44px]", "bg-down");
  });

  it("omits blank order units and distinguishes each action from the side control", async () => {
    data.markets = [{ ...MARKET, baseAsset: { ...MARKET.baseAsset, ticker: " " },
      quoteAsset: { ...MARKET.quoteAsset, ticker: undefined } }];
    await renderPro();
    expect(screen.getByRole("textbox", { name: "Price" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Amount" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Buy order" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Sell" }));
    expect(screen.getByRole("button", { name: "Sell order" })).toBeDisabled();
  });

  it("keeps the order action named while placement is pending", async () => {
    data.placing = true;
    await renderPro();
    const action = screen.getByRole("button", { name: "Buy Unit" });
    expect(action).toBeDisabled();
    expect(action).toHaveAttribute("aria-busy", "true");
  });

  it("keeps keyboard focus on the chosen side when the Advanced form changes", async () => {
    await renderPro();
    const button = (name: string) => screen.getByRole("button", { name });
    button("Buy").focus();
    await userEvent.tab();
    expect(button("Sell")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(button("Sell")).toHaveAttribute("aria-pressed", "true");
    expect(button("Sell")).toHaveClass("bg-down", "text-on-action");
    expect(button("Sell")).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(button("Buy")).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(button("Buy")).toHaveAttribute("aria-pressed", "true");
    expect(button("Buy")).toHaveClass("bg-up", "text-on-action");
    expect(button("Buy")).toHaveFocus();
  });

  it.each(["failure", "empty", "other focus"])("keeps Enter on a safe control when grouped rows vanish on refresh (%s)", async state => {
    const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
      <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
    </MemoryRouter>;
    const view = render(page());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: new RegExp(TERMS.advancedView, "i") }));
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await user.type(price, "3");
    await user.type(amount, "2");
    const group = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await user.selectOptions(group, "10");
    const row = screen.getByRole("button", { name: TERMINAL.useAsk("10", "VQ") });
    row.focus();
    expect(row).toHaveFocus();
    if (state === "other focus") amount.focus();
    data.deepEmpty = state === "empty";
    data.deepError = !data.deepEmpty;
    view.rerender(page());
    expect(row).not.toBeInTheDocument();
    expect(screen.getByText(data.deepEmpty ? TERMINAL.deepEmpty : TERMINAL.deepError)).toBeVisible();
    expect(state === "other focus" ? amount : group).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(price).toHaveValue("3");
    expect(amount).toHaveValue("2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each(["keyboard", "pointer"])("recovers grouped prices by %s without touching the draft or trading", async method => {
    data.deepError = true;
    const user = userEvent.setup();
    const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
      <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
    </MemoryRouter>;
    const view = render(page());
    const update = (failed: boolean, loading: boolean) => {
      data.deepError = failed;
      data.deepLoading = loading;
      view.rerender(page());
    };
    await user.click(screen.getByRole("button", { name: new RegExp(TERMS.advancedView, "i") }));
    await user.click(screen.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }));
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await user.type(price, "3");
    await user.type(amount, "2");
    const grouping = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await user.selectOptions(grouping, "10");
    expect(screen.getByText(TERMINAL.deepError)).toBeVisible();
    expect(screen.queryByRole("button", { name: TERMINAL.useAsk("10", "VQ") })).toBeNull();
    const retry = screen.getByRole("button", { name: SHELL.tryAgain });
    // These are the two regions the shell measures while an error notice is open.
    const heading = grouping.closest("[data-book-heading]");
    const recovery = retry.closest("[data-book-recovery]");
    expect(heading).toContainElement(screen.getByText(ADVANCED_TERMS.book));
    expect(recovery).toContainElement(screen.getByText(TERMINAL.deepError));
    expect(recovery).toContainElement(screen.getByText(TERMINAL.deepHint));
    expect(screen.getByText(TERMINAL.deepError)).toHaveAttribute("role", "alert");
    expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
    // Keep room for the 237px fallback word at quadruple text, even beside both forms.
    expect(recovery).not.toHaveClass("px-3");
    expect(recovery?.closest(".grid-cols-1")?.className).toContain("minmax(256px,0.6fr)");
    for (const attempt of [1, 2]) {
      if (method === "keyboard") {
        retry.focus();
        await user.keyboard("{Enter}");
      } else await user.click(retry);
      expect(data.retryDepth).toHaveBeenCalledTimes(attempt);
      expect(data.retryDepth).toHaveBeenLastCalledWith({ cancelRefetch: false });
      update(false, true);
      expect(screen.getByText(TERMINAL.deepLoading)).toBeVisible();
      expect(recovery).toContainElement(screen.getByText(TERMINAL.deepLoading));
      expect(screen.getByText(TERMINAL.deepLoading)).toHaveAttribute("role", "status");
      expect(retry).toHaveAccessibleDescription(TERMINAL.deepHint);
      expect(recovery).toContainElement(retry);
      expect(retry).toHaveAttribute("aria-disabled", "true");
      expect(retry).toHaveFocus();
      await user.keyboard("{Enter} ");
      await user.click(retry);
      expect(data.retryDepth).toHaveBeenCalledTimes(attempt);
      if (attempt === 1) {
        update(true, false);
        expect(screen.getByText(TERMINAL.deepError)).toBeVisible();
        expect(retry).toHaveFocus();
        expect(retry).not.toHaveAttribute("aria-disabled", "true");
      }
    }
    if (method === "pointer") amount.focus();
    const changes = new MutationObserver(() => {});
    changes.observe(view.container, { childList: true, subtree: true, attributeFilter: ["role"], attributeOldValue: true });
    update(false, false);
    const falseAlarm = changes.takeRecords().some(change =>
      change.oldValue === "alert" || (change.target instanceof Element && change.target.getAttribute("role") === "alert") || [...change.addedNodes, ...change.removedNodes].some(node =>
        node instanceof Element && (node.matches('[role="alert"]') || node.querySelector('[role="alert"]'))));
    changes.disconnect();
    expect(falseAlarm).toBe(false);
    expect(screen.getByRole("button", { name: TERMINAL.useAsk("10", "VQ") })).toBeVisible();
    expect(screen.queryByRole("button", { name: SHELL.tryAgain })).toBeNull();
    expect(recovery).not.toBeInTheDocument();
    expect(heading).toContainElement(grouping);
    expect(method === "keyboard" ? grouping : amount).toHaveFocus();
    expect(grouping).toHaveValue("10");
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue(MARKET.id);
    expect(screen.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(price).toHaveValue("3");
    expect(amount).toHaveValue("2");
    await user.selectOptions(grouping, "1");
    expect(screen.getByRole("button", { name: TERMINAL.useAsk("1", "VQ") })).toBeVisible();
    expect(data.retryDepth).toHaveBeenCalledTimes(2);
    expect(data.place).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers 1x when grouped prices fail and distinguishes a confirmed empty book", async () => {
    data.deepError = true;
    await renderPro();
    const grouping = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await userEvent.selectOptions(grouping, "100");
    expect(screen.getByText(TERMINAL.deepError)).toBeVisible();
    expect(TERMINAL.deepHint).toContain("1x");
    expect(screen.getByText(TERMINAL.deepHint)).toBeVisible();
    expect(screen.queryByText(TERMINAL.deepEmpty)).toBeNull();
    await userEvent.selectOptions(grouping, "1");
    expect(screen.getByRole("button", { name: TERMINAL.useAsk("1", "VQ") })).toBeVisible();
    data.deepError = false;
    data.deepEmpty = true;
    await userEvent.selectOptions(grouping, "10");
    expect(screen.getByText(TERMINAL.deepEmpty)).toBeVisible();
    expect(screen.queryByText(TERMINAL.deepError)).toBeNull();
    expect(screen.queryByText(TERMINAL.deepLoading)).toBeNull();
    expect(screen.queryByRole("button", { name: SHELL.tryAgain })).toBeNull();
    expect(data.retryDepth).not.toHaveBeenCalled();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps a failed snapshot unavailable while the next refresh is fetching", async () => {
    data.deepError = true;
    data.deepRefreshing = true;
    await renderPro();
    const grouping = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await userEvent.selectOptions(grouping, "10");
    expect(screen.getByText(TERMINAL.deepLoading)).toBeVisible();
    expect(screen.queryByText(TERMINAL.deepError)).toBeNull();
    expect(screen.queryByRole("button", { name: TERMINAL.useAsk("10", "VQ") })).toBeNull();
    await userEvent.selectOptions(grouping, "1");
    expect(screen.getByRole("button", { name: TERMINAL.useAsk("1", "VQ") })).toBeVisible();
    expect(data.retryDepth).not.toHaveBeenCalled();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps a selectable boundary visible beside its range when the tick display has too few places", async () => {
    const unit = "0." + "0".repeat(37);
    data.markets = [{
      ...MARKET, quotePrecision: 0, quoteAsset: { ...MARKET.quoteAsset, decimal: 38 },
      orderTerms: { ...MARKET.orderTerms, lot: "2" },
    }];
    data.deepSnapshot = { asks: [], bids: [[unit + "1", "2"], [unit + "5", "2"]] };
    await renderPro();
    const group = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await userEvent.selectOptions(group, "10");
    const boundary = unit + "5";
    expect(screen.getByText(`Below ${boundary} VQ`)).toBeVisible();
    const bid = screen.getByRole("button", { name: TERMINAL.useBid(boundary, "VQ") });
    expect(bid.firstElementChild).toHaveTextContent(boundary);
    await userEvent.click(bid);
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue(boundary);
    expect(data.place).not.toHaveBeenCalled();
  });

  it("shows bids below 100 ticks without selecting them or changing the sell draft", async () => {
    const user = userEvent.setup();
    await renderPro();
    await user.click(screen.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true }));
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await user.type(price, "3");
    await user.type(amount, "2");
    const group = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await user.selectOptions(group, "100");
    const range = screen.getByText("Below 100 VQ");
    expect(range).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Use bid price/ })).toBeNull();
    await user.click(range);
    expect(screen.getByRole("group", { name: "Bids below 100 VQ" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).toBeNull();
    const ask = screen.getByRole("button", { name: TERMINAL.useAsk("100", "VQ") });
    ask.focus();
    await user.keyboard("{ArrowDown}");
    expect(ask).toHaveFocus();
    expect(price).toHaveValue("3");
    expect(amount).toHaveValue("2");
    expect(screen.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveValue(MARKET.id);
    await user.selectOptions(group, "10");
    expect(range).not.toBeInTheDocument();
    const bid = screen.getByRole("button", { name: TERMINAL.useBid("20", "VQ") });
    bid.focus();
    await user.keyboard("{Enter}");
    expect(price).toHaveValue("20");
    await user.selectOptions(group, "1");
    expect(screen.getByRole("button", { name: TERMINAL.useAsk("1", "VQ") })).toBeVisible();
    expect(price).toHaveValue("20");
    expect(amount).toHaveValue("2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("uses readable theme colours for native tick grouping without changing a sell draft", async () => {
    await renderPro();
    const user = userEvent.setup();
    const grouping = screen.getByRole("combobox", { name: TERMINAL.grouping });
    const pair = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    const sell = () => screen.getByRole("button", { name: SIMPLE_TRADE.sell, exact: true });
    await user.click(sell());
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
    await user.type(price, "3");
    await user.type(amount, "2");
    const captions = grouping.closest("[data-book-heading]")!.nextElementSibling!;
    expect.soft(captions).toHaveClass("text-xs");
    expect(captions).toHaveTextContent(HISTORY.tradePrice);
    expect(captions).toHaveTextContent(TERMINAL.size);
    expect(grouping.tagName).toBe("SELECT");
    expect(within(grouping).getAllByRole("option").map(option => option.textContent)).toEqual(["1x", "10x", "100x"]);
    for (const multiple of ["10", "100", "1"]) {
      await user.selectOptions(grouping, multiple);
      expect(grouping).toHaveValue(multiple);
      expect(screen.getByRole("button", { name: TERMINAL.useAsk(multiple, "VQ") })).toBeVisible();
      expect(pair).toHaveValue(MARKET.id);
      expect(sell()).toHaveAttribute("aria-pressed", "true");
      expect(price).toHaveValue("3");
      expect(amount).toHaveValue("2");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(data.place).not.toHaveBeenCalled();
    }
    expect(grouping).toHaveClass("bg-surface-2", "text-text", "border-muted", "focus-visible:outline-current");
  });

  it("gives tick grouping and grouped prices touch targets", async () => {
    await renderPro();
    const grouping = screen.getByRole("combobox", { name: "Group prices by tick" });
    await userEvent.selectOptions(grouping, "10");
    const ask = screen.getByRole("button", { name: "Use ask price 10 VQ" });
    expect(grouping).toHaveClass("min-h-[44px]", "min-w-[44px]");
    expect(ask).toHaveClass("min-h-[44px]");
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each(["side", "price", "amount", "type"])("clears the book announcement after a change of %s", async change => {
    await renderPro();
    const button = (name: string) => screen.getByRole("button", { name });
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "3");
    await userEvent.click(button("Market"));
    await userEvent.click(button("Use ask price 1 VQ"));
    const notice = screen.getByText(/limit/i, { selector: '[aria-live="polite"]' });
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("3");
    if (change === "price" || change === "amount") await userEvent.clear(screen.getByRole("textbox", { name: change === "price" ? /Price/ : /Amount/ }));
    else await userEvent.click(button(change === "side" ? "Sell" : "Market"));
    expect(notice).toBeEmptyDOMElement();
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each([
    ["Buy", "ask", "1"],
    ["Sell", "bid", "9007199254740993.02"],
  ])("announces the active %s draft and exact quote when a book price switches Market to Limit", async (side, level, price) => {
    await renderPro();
    if (side === "Sell") await userEvent.click(screen.getByRole("button", { name: "Sell" }));
    await userEvent.click(screen.getByRole("button", { name: "Market" }));
    const row = screen.getByRole("button", { name: `Use ${level} price ${price} VQ` });
    row.focus();
    await userEvent.keyboard("{Enter}");
    const notice = screen.getByText(/limit/i, { selector: '[aria-live="polite"]' });
    expect(notice).toHaveTextContent(side);
    expect(notice).toHaveTextContent(`${price} VQ`);
    expect(notice).toHaveTextContent(/not sent|no order was placed/i);
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue(price);
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    await userEvent.keyboard("{Enter}");
    expect(notice).toBeEmptyDOMElement();
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each(["Price (VQ)", "Amount (Unit)"])("focuses the right Advanced input from its visible %s label", async label => {
    await renderPro();
    const input = screen.getByRole("textbox", { name: label });
    await userEvent.click(screen.getByText(label));
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute("aria-invalid", "true");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it.each([
    [SIMPLE_TRADE.buy, TERMINAL.buyForm, "text-up"],
    [SIMPLE_TRADE.sell, TERMINAL.sellForm, "text-down"],
  ])("keeps %s beside Amount on both order types without changing the field name or sending", async (side, group, tone) => {
    await renderPro();
    if (side === SIMPLE_TRADE.sell) await userEvent.click(screen.getByRole("button", { name: side }));
    const form = within(screen.getByRole("group", { name: group }));
    for (const type of [ORDER_OPTIONS.limit, ORDER_OPTIONS.market]) {
      const mode = form.getByRole("button", { name: type });
      await userEvent.click(mode);
      const name = TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit");
      const amount = form.getByRole("textbox", { name }) as HTMLInputElement;
      await userEvent.clear(amount);
      await userEvent.type(amount, "0");
      const label = amount.labels![0];
      const caption = label.parentElement!;
      expect.soft(caption).toHaveTextContent(side);
      expect.soft(label.textContent).toBe(name);
      const word = within(caption).queryByText(side);
      expect.soft(word).toHaveClass(tone);
      await userEvent.tab();
      await userEvent.click(label);
      expect(amount).toHaveFocus();
      expect(amount).toHaveAccessibleName(name);
      expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
      expect(amount).toHaveValue("0");
      expect(mode).toHaveAttribute("aria-pressed", "true");
      await userEvent.clear(amount);
      await userEvent.type(amount, "1.200");
      expect(amount).not.toHaveAttribute("aria-invalid", "true");
      expect(amount).toHaveValue("1.200");
      expect.soft(caption).toHaveTextContent(side);
      expect.soft(label.textContent).toBe(name);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(data.place).not.toHaveBeenCalled();
    }
  });

  it("names the order type choices within each side and distinguishes focus from activation", async () => {
    await renderPro();
    for (const side of [TERMINAL.buyForm, TERMINAL.sellForm]) {
      if (side === TERMINAL.sellForm) await userEvent.click(screen.getByRole("button", { name: SIMPLE_TRADE.sell }));
      const form = within(screen.getByRole("group", { name: side }));
      const types = within(form.getByRole("group", { name: ORDER_OPTIONS.type }));
      const limit = types.getByRole("button", { name: ORDER_OPTIONS.limit });
      const market = types.getByRole("button", { name: ORDER_OPTIONS.market });
      await userEvent.click(limit);
      await userEvent.tab();
      expect(market).toHaveFocus();
      expect(limit).toHaveAttribute("aria-pressed", "true");
      expect(market).toHaveAttribute("aria-pressed", "false");
      await userEvent.keyboard("{Enter}");
      expect(market).toHaveAttribute("aria-pressed", "true");
      expect(form.queryByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") })).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(data.place).not.toHaveBeenCalled();
    }
  });

  it("describes each invalid Advanced field separately and clears only the corrected error", async () => {
    await renderPro();
    const price = screen.getByRole("textbox", { name: /Price/ });
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    await userEvent.type(price, "1..2");
    await userEvent.type(amount, "0");
    const priceError = screen.getByText(/price.*digits/i);
    const amountError = screen.getByText(/amount.*greater than zero/i);
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(amount).toHaveAttribute("aria-invalid", "true");
    expect(price).toHaveAccessibleDescription(priceError.textContent!);
    expect(amount).toHaveAccessibleDescription(amountError.textContent!);
    await userEvent.clear(price);
    await userEvent.type(price, ".12");
    expect(price).toHaveFocus();
    expect(price).not.toHaveAttribute("aria-invalid", "true");
    expect(price).not.toHaveAttribute("aria-describedby");
    expect(amount).toHaveAccessibleDescription(amountError.textContent!);
    expect(data.place).not.toHaveBeenCalled();
  });

  it("clears the linked price warning when a keyboard book selection fixes the price", async () => {
    await renderPro();
    const price = screen.getByRole("textbox", { name: /Price/ });
    await userEvent.type(price, "0");
    expect(price).toHaveAccessibleDescription(/price.*greater than zero/i);
    const ask = screen.getByRole("button", { name: "Use ask price 1 VQ" });
    ask.focus();
    await userEvent.keyboard("{Enter}");
    expect(ask).toHaveFocus();
    expect(price).toHaveValue("1");
    expect(price).not.toHaveAttribute("aria-describedby");
    expect(price).not.toHaveAttribute("aria-invalid", "true");
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps amount advice when switching away from a bad limit price", async () => {
    await renderPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "1..2");
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "0");
    expect(screen.getByText(/price.*digits/i)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Market" }));
    expect(screen.queryByText(/price.*digits/i)).toBeNull();
    expect(screen.getByText(/amount.*greater than zero/i)).toBeVisible();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveAccessibleDescription(/amount.*greater than zero/i);
    await userEvent.click(screen.getByRole("button", { name: "Limit" }));
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveAccessibleDescription(/price.*digits/i);
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each(["0", "1..2"])("names the price in the limit price correction for %s", async raw => {
    await renderPro();
    const price = screen.getByRole("textbox", { name: /Price/ });
    await userEvent.type(price, raw);
    const warning = screen.getByText(/greater than zero|digits/i);
    expect(warning).toHaveTextContent(/price/i);
    expect(warning).not.toHaveTextContent(/amount/i);
    await userEvent.clear(price);
    await userEvent.type(price, ".12");
    expect(warning).not.toBeInTheDocument();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("shows the twelve best asks, the best one next to the mid price", async () => {
    await renderPro();
    expect(screen.getByTestId("trade-recovery")).toBeInTheDocument();
    const asks = screen
      .getAllByRole("button", { name: /^Use ask price/ })
      .map((b) => Number(b.getAttribute("aria-label")?.match(/price ([\d.]+)/)?.[1]));
    expect(asks).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("shows an open order's amount", async () => {
    await renderPro();
    const row = screen.getByText("0.002").closest("div")!;
    expect(within(row).getByText("0.5")).toBeInTheDocument();
    expect(within(row).getByText("Buy")).toBeInTheDocument();
  });

  it("shows a missing order status as not known, never OPEN", async () => {
    data.orders = [{ ...ORDER, status: undefined }];
    await renderPro();
    const row = screen.getByText("0.002").closest("div")!;
    expect(within(row).getByText(ORDER_STATUS.unknown)).toBeInTheDocument();
    expect(within(row).queryByText("OPEN")).toBeNull();
  });

  it("shows the status the gateway sent", async () => {
    // Positive twin of the test above: the same query finds OPEN when it was sent.
    await renderPro();
    const row = screen.getByText("0.002").closest("div")!;
    expect(within(row).getByText("OPEN")).toBeInTheDocument();
  });

  it("paints a recent trade with no price change neutral, and a rise green", async () => {
    data.trades = [{ price: 7.25, qty: 1 }, { price: 8.5, qty: 1, price_change: 0.1 }];
    await renderPro();
    expect(screen.getByText("7.25")).toHaveClass("text-text");
    expect(screen.getByText("7.25")).not.toHaveClass("text-up");
    expect(screen.getByText("8.5")).toHaveClass("text-up");
  });
});

describe("the market switcher", () => {
  it("lists the venue's markets and opens the chosen one", async () => {
    await renderPro();
    const select = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([MARKET.name, OTHER.name]);
    await userEvent.selectOptions(select, OTHER.id);
    expect(screen.getByTestId("where")).toHaveTextContent(TRADE.trading(OTHER.id));
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveFocus();
  });

  it("keeps the current market and says so when the list fails", async () => {
    data.markets = [];
    data.marketsError = true;
    render(
      <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
        <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
      </MemoryRouter>
    );
    const select = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    expect(within(select).getAllByRole("option")).toHaveLength(1);
    expect(screen.getByText(MARKET_SWITCH.failed)).toBeInTheDocument();
  });
});

describe("the market bar's 24-hour figures (issue #52)", () => {
  const renderBar = () =>
    render(
      <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
        <Routes>
          <Route path="/trading/:id" element={<Trade />} />
        </Routes>
      </MemoryRouter>
    );

  it.each([false, true])("keeps Last in the same digit groups as Markets with daily data %s", daily => {
    data.markets = [{ ...MARKET, last: "9007199254740993.000001",
      ...(daily ? { volume: 1234, price_change_percent_num: 1.5 } : {}) }];
    renderBar();
    const value = screen.getByText(DAY_FIGURES.last).nextElementSibling!;
    expect(value.textContent).toBe("9,007,199,254,740,993.000001");
    const groups = Array.from(value.childNodes).filter(node => node.nodeType === Node.TEXT_NODE);
    expect(groups.map(group => group.textContent)).toEqual(["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"]);
    expect(value.querySelectorAll("wbr")).toHaveLength(7);
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each([[null, UNKNOWN_FIGURE], ["0", "0"], ["0.5", "0.5"]] as const)(
    "distinguishes a missing last price from a measurement of %s", (last, expected) => {
      data.markets = [{ ...MARKET, last }];
      renderBar();
      expect(screen.getByText(DAY_FIGURES.last).nextElementSibling?.textContent).toBe(expected);
      expect(screen.getByText(DAY_FIGURES.notYet)).toBeVisible();
    },
  );

  it("says once that there are none yet, instead of a hyphen for each, when no market has any", () => {
    data.markets = [{ ...MARKET, last: 0.5, volume: null, price_change_percent_num: Number.NaN }, OTHER];
    renderBar();
    expect(screen.getByText(DAY_FIGURES.notYet)).toBeInTheDocument();
    expect(screen.getByText(DAY_FIGURES.notYet)).toHaveClass("text-xs");
    expect(screen.queryByText("24h Volume")).toBeNull();
    expect(screen.queryByText("24h")).toBeNull();
    // The last price is still a real figure and still shown.
    expect(screen.getByText("Last").nextSibling).toHaveTextContent("0.5");
  });

  it("shows the change and the volume when the venue sends them", () => {
    data.markets = [{ ...MARKET, last: 0.5, volume: 1234, price_change_percent_num: 1.5 }, OTHER];
    renderBar();
    expect(screen.getByText("24h Volume")).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("24h")).toBeInTheDocument();
    // The Simple view under the bar shows the same change next to its price.
    expect(screen.getAllByText("+1.50%").length).toBeGreaterThan(0);
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
  });

  it("says nothing about 24-hour figures while the first tickers load, so the sentence does not flash", () => {
    data.markets = [{ ...MARKET, volume: null, price_change_percent_num: Number.NaN }, OTHER];
    data.tickerLoading = true;
    data.tickersRead = 0;
    renderBar();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
    expect(screen.queryByText("24h Volume")).toBeNull();
    expect(screen.getByText("Last")).toBeInTheDocument();
  });

  it("does not say there are none when no ticker could be read", () => {
    data.markets = [{ ...MARKET, volume: null, price_change_percent_num: Number.NaN }, OTHER];
    data.tickersRead = 0;
    renderBar();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
    expect(screen.queryByText("24h Volume")).toBeNull();
  });
});

it("names the empty waiting list on the Advanced screen", async () => {
  data.orders = [];
  await renderPro();
  expect(screen.getByText("No orders are waiting.")).toBeVisible();
});

it("distinguishes the displayed waiting count from market scope at cancellation time", async () => {
  data.orders = [ORDER, { ...ORDER, orderId: "62", market: OTHER }, { ...ORDER, orderId: "63", status: "CLOSED" }];
  await renderPro();
  await userEvent.click(screen.getByRole("button", { name: "Cancel all on Unit/VQ" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText(/1 waiting order on Unit\/VQ/)).toBeVisible();
  expect(dialog.getByText(/still waiting.*when .*request/i)).toBeVisible();
  expect(dialog.queryByText(/Other\/VQ|all markets/)).toBeNull();
  await userEvent.click(dialog.getByRole("button", { name: "Keep them" }));
  expect(data.bulk).not.toHaveBeenCalled();
});

it("explains the price and place lost when cancelling all orders", async () => {
  await renderPro();
  await userEvent.click(screen.getByRole("button", { name: /Cancel all on Unit/ }));
  expect(screen.getByText("Cancel waiting orders?")).toBeVisible();
  expect(screen.getByText("They lose their place in line. The price may change before you place them again.")).toBeVisible();
});

describe("Advanced market discovery and book edits", () => {
  it("searches names and symbols, filters shared favourites, stars without navigating, then opens a result", async () => {
    data.markets = [MARKET, { ...OTHER, isFavourite: true, quoteAsset: { ...OTHER.quoteAsset, name: "Venue dollar", ticker: "VDL" } }];
    await renderPro();
    await userEvent.click(screen.getByRole("button", { name: "Find a market" }));
    const results = within(screen.getByRole("group", { name: "Find a market" }));
    const search = results.getByRole("searchbox");
    for (const query of ["coAStaL", "venue dollar", "other", " vdL "]) {
      await userEvent.clear(search); await userEvent.type(search, query);
      expect(results.getByRole("button", { name: OTHER.name, exact: true })).toBeVisible();
      expect(results.queryByRole("button", { name: MARKET.name, exact: true })).toBeNull();
    }
    await userEvent.clear(search); await userEvent.type(search, "missing");
    expect(results.getByText("No markets match.")).toBeVisible();
    await userEvent.clear(search);
    await userEvent.click(results.getByRole("checkbox", { name: "Favourites only" }));
    expect(results.queryByRole("button", { name: MARKET.name, exact: true })).toBeNull();
    await userEvent.click(results.getByRole("button", { name: "Remove Other/VQ from favourites" }));
    expect(data.toggle).toHaveBeenCalledWith(OTHER.id);
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/UnitVQ");
    await userEvent.click(results.getByRole("button", { name: OTHER.name, exact: true }));
    expect(screen.getByTestId("where")).toHaveTextContent(TRADE.trading(OTHER.id));
    expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveFocus();
  });
  it("picks the best exact book price without changing size or sending", async () => {
    await renderPro();
    const bids = screen.getAllByRole("button", { name: /^Use bid price/ });
    expect(bids[0]).toHaveAccessibleName("Use bid price 9007199254740993.02 VQ");
    await userEvent.click(bids[0]);
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("9007199254740993.02");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(data.place).not.toHaveBeenCalled();
  });
});

it("keeps a draft on the current pair when its friendly route differs from the market id", async () => {
  await renderPro();
  const amount = screen.getByRole("textbox", { name: "Amount (Unit)" });
  await userEvent.type(amount, "12");
  await userEvent.click(screen.getByRole("button", { name: MARKET_SWITCH.find }));
  const results = within(screen.getByRole("group", { name: MARKET_SWITCH.find }));
  results.getByRole("button", { name: MARKET.name, exact: true }).focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveFocus();
  expect(screen.getByRole("textbox", { name: "Amount (Unit)" })).toHaveValue("12");
  expect(screen.getByTestId("where")).toHaveTextContent("/trading/UnitVQ");
  expect(data.place).not.toHaveBeenCalled();
});

it("keeps search open on its trigger and closes on backward exit to the market selector", async () => {
  await renderPro();
  const trigger = screen.getByRole("button", { name: MARKET_SWITCH.find });
  await userEvent.click(trigger);
  await userEvent.tab({ shift: true });
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  await userEvent.tab({ shift: true });
  expect(screen.getByRole("combobox", { name: MARKET_SWITCH.label })).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it("closes the market finder when Tab leaves its last favourite without taking focus back", async () => {
  await renderPro();
  const trigger = screen.getByRole("button", { name: MARKET_SWITCH.find });
  await userEvent.click(trigger);
  const results = within(screen.getByRole("group", { name: MARKET_SWITCH.find }));
  const buttons = results.getAllByRole("button");
  buttons[buttons.length - 1].focus();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Simple", exact: true })).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("searchbox")).toBeNull();
});

it("closes market search with Escape and restores focus to the trigger", async () => {
  await renderPro();
  const trigger = screen.getByRole("button", { name: "Find a market" });
  await userEvent.click(trigger);
  expect(screen.getByRole("searchbox")).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(trigger).toHaveFocus();
});

it("groups the deep book only, keeps raw levels at 1x, and shows refresh failures", async () => {
  await renderPro();
  const grouping = screen.getByRole("combobox", { name: "Group prices by tick" });
  await userEvent.selectOptions(grouping, "10");
  const row = screen.getByRole("button", { name: "Use ask price 10 VQ" });
  expect(row).toHaveTextContent("6");
  await userEvent.click(row);
  expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("10");
  expect(screen.queryByRole("button", { name: "Use ask price 1 VQ" })).toBeNull();
  data.deepError = true;
  await userEvent.selectOptions(grouping, "100");
  expect(screen.getByText("Could not read more prices.")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^Use ask/ })).toBeNull();
  data.deepError = false; data.deepLoading = true;
  await userEvent.selectOptions(grouping, "10");
  expect(screen.getByText("Reading more prices now.")).toBeVisible();
  await userEvent.selectOptions(grouping, "1");
  expect(screen.getByRole("button", { name: "Use ask price 1 VQ" })).toBeVisible();
});

it("moves through adjacent book rows without changing the draft until a row is chosen", async () => {
  await renderPro();
  const ask = screen.getByRole("button", { name: "Use ask price 1 VQ" });
  ask.focus();
  await userEvent.keyboard("{ArrowDown}");
  const bid = screen.getAllByRole("button", { name: /^Use bid/ })[0];
  expect(bid).toHaveFocus();
  expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("");
  await userEvent.keyboard("{ArrowUp}{Enter}");
  expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("1");
  expect(data.place).not.toHaveBeenCalled();
});

it("embeds recent orders, trades and account funds under the chart", async () => {
  await renderPro();
  await userEvent.click(screen.getByRole("button", { name: HISTORY.orderList }));
  expect(await screen.findByText(/^No recent orders (on|from) 20/)).toBeVisible();
  expect(screen.getByText("Only the most recent orders and trades are shown.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: HISTORY.tradeList }));
  expect(await screen.findByText(/^No recent trades (on|from) 20/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Funds", exact: true }));
  expect((await screen.findAllByText("In your wallet", { exact: true }))[0]).toBeVisible();
  expect(screen.getByText("4.625 VQ")).toBeVisible();
  expect(screen.getByRole("link", { name: /^Add VQ/ })).toHaveAttribute("href", "/wallet/transfer?direction=to-trading&asset=local%3A7");
});

it("names the account-wide scope and count before confirmation and hides unsafe actions on a failed read", async () => {
  data.orders = [ORDER, { ...ORDER, orderId: "62", market: OTHER }, { ...ORDER, orderId: "63", status: "CLOSED" }];
  await renderPro();
  const button = screen.getByRole("button", { name: "Cancel all on all markets (2)" });
  await userEvent.click(button);
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("Across all markets, 2 orders still wait.")).toBeVisible();
  expect(dialog.getByText("This stops all orders still waiting when your request gets there.")).toBeVisible();
  expect(data.bulk).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole("button", { name: "Keep them" }));
  expect(data.bulk).not.toHaveBeenCalled();
  data.readFailed = true;
  await userEvent.click(screen.getByRole("button", {name:HISTORY.orderList}));
  await userEvent.click(screen.getByRole("button", {name:"Waiting trades"}));
  expect(screen.queryByRole("button", {name:/Cancel all on all markets/})).toBeNull();
});

it("counts waiting orders across markets even if a row lacks the market needed for single cancel", async () => {
  data.orders = [ORDER, { ...ORDER, orderId: "89", market: null }];
  await renderPro();
  expect(screen.getByRole("button", {name:/^Cancel .*all markets \(2\)$/})).toBeVisible();
});
it("uses each waiting order's market precision on an account-wide list", async () => {
  data.markets = [{...MARKET, quotePrecision: 1}, OTHER];
  data.orders = [{...ORDER, market: {...OTHER, quotePrecision: 6, basePrecision: 5}, price: 0.000003, quantity:"0.00002"}];
  await renderPro();
  expect(screen.getByText("0.000003")).toBeVisible();
  expect(screen.getByText("0.00002")).toBeVisible();
});

it("distinguishes the cancellation controls in the Advanced waiting list", async () => {
  data.orders = [ORDER, { ...ORDER, orderId: "62", market: OTHER }, { ...ORDER, orderId: "63", status: "CLOSED" }];
  await renderPro();
  const buttons = screen.getAllByRole("button", { name: "Cancel" });
  expect(buttons).toHaveLength(3);
  expect.soft(buttons[0]).toHaveAccessibleDescription(/order 61/i);
  expect.soft(buttons[1]).toHaveAccessibleDescription(/order 62/i);
  expect.soft(buttons[2]).toHaveAccessibleDescription(/order 63.*closed/i);
  expect(buttons[2]).toBeDisabled();
});

describe("Advanced waiting order details", () => {
  it.each([
    ["Bid", HISTORY.buy, "text-up"],
    ["Ask", HISTORY.sell, "text-down"],
    [undefined, UNKNOWN_FIGURE, "text-muted"],
    ["unrecognised", UNKNOWN_FIGURE, "text-muted"],
  ] as const)("shows only a known side for %s", async (side, label, tone) => {
    data.orders = [{ ...ORDER, side }];
    await renderPro();
    const row = screen.getByRole("button", { name: "Cancel" }).closest("div.grid")!;
    const cell = row.children[1];
    expect.soft(cell.textContent).toBe(label);
    expect(cell).toHaveClass(tone);
  });

  it.each([
    ["reported remainder", { remainingQuantity: "3.25" }, "3.25"],
    ["earlier order with a known fill", {}, "4.25"],
    ["no fill data", { filledQuantity: undefined }, UNKNOWN_FIGURE],
    ["inconsistent fill", { filledQuantity: "6" }, UNKNOWN_FIGURE],
    ["unreadable remainder", { remainingQuantity: "bad" }, UNKNOWN_FIGURE],
    ["explicit zero", { remainingQuantity: "0" }, "0"],
  ] as const)("shows what is still waiting for %s", async (_, details, expected) => {
    data.orders = [{ ...ORDER, quantity: "5", filledQuantity: "0.75", ...details }];
    await renderPro();
    const row = screen.getByRole("button", { name: "Cancel" }).closest("div.grid")!;
    expect.soft(row.children[3].textContent).toBe(expected);
    expect.soft(row.children[3].textContent).not.toBe("5");
    expect(screen.queryByText(WAITING_TRADES.remaining)).toBeInTheDocument();
  });
});

it("keeps waiting figures exact and breakable between digit groups on both sides", async () => {
  const exact = { ...ORDER, priceText: "9007199254740993.000001", remainingQuantity: "0.000000000001" };
  data.orders = [{ ...exact, side: "Bid" }, { ...exact, orderId: "62", side: "Ask" },
    { ...exact, orderId: "63", priceText: "bad", remainingQuantity: null }];
  await renderPro();
  const table = screen.getByRole("table", { name: TERMINAL.waitingTrades });
  const rows = within(table).getAllByRole("row").slice(1);
  expect(rows).toHaveLength(3);
  for (const [i, side] of [HISTORY.buy, HISTORY.sell].entries()) {
    const cells = within(rows[i]).getAllByRole("cell");
    expect(cells[1]).toHaveTextContent(side);
    for (const [index, parts] of [
      ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"],
      ["0.", "000", "000", "000", "001"],
    ].entries()) {
      const cell = cells[index + 2];
      expect(cell.textContent).toBe(parts.join(""));
      expect(cell).toHaveAccessibleName(parts.join(""));
      expect.soft(cell.querySelectorAll("wbr")).toHaveLength(parts.length - 1);
    }
  }
  const unknown = within(rows[2]).getAllByRole("cell");
  for (const cell of unknown.slice(2, 4)) expect(cell.textContent).toBe(UNKNOWN_FIGURE);
  expect(data.place).not.toHaveBeenCalled();
  expect(data.bulk).not.toHaveBeenCalled();
});

it("keeps exact waiting prices and partial fills beyond the market's display precision", async () => {
  const market = { ...MARKET, quotePrecision: 3, basePrecision: 2 };
  data.orders = [
    { ...ORDER, market, priceText: "9007199254740993.000001", price: 9007199254740992, remainingQuantity: "0.000000000001" },
    { ...ORDER, market, orderId: "62", price: 1.25, quantity: "9007199254740995.000000000001", filledQuantity: "9007199254740995" },
    { ...ORDER, market, orderId: "63", priceText: "broken", remainingQuantity: null },
    { ...ORDER, market, orderId: "64", priceText: null, remainingQuantity: "0" },
  ];
  await renderPro();
  const cells = screen.getAllByRole("button", { name: "Cancel" }).map(button =>
    Array.from(button.closest("div.grid")!.querySelectorAll(".mono"), cell => cell.textContent));
  expect(cells).toEqual([
    ["9,007,199,254,740,993.000001", "0.000000000001"],
    ["1.250", "0.000000000001"],
    [UNKNOWN_FIGURE, UNKNOWN_FIGURE],
    [UNKNOWN_FIGURE, "0.00"],
  ]);
});

it.each(["empty", "populated"])("retries a failed waiting read in place until %s recovery", async outcome => {
  data.readFailed = true;
  const user = userEvent.setup();
  const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
    <Routes><Route path="/trading/:id" element={<><Trade /><Where /></>} /></Routes>
  </MemoryRouter>;
  const view = render(page());
  await user.click(screen.getByRole("button", { name: TERMS.advanced }));
  const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
  const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "Unit") });
  await user.type(price, "2.50");
  await user.type(amount, "3.10");
  const waiting = screen.getByRole("button", { name: TERMINAL.waitingTrades });
  const table = screen.getByRole("table", { name: TERMINAL.waitingTrades });
  const list = within(table.parentElement!);
  const checkDraft = () => {
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/UnitVQ");
    expect(waiting).toHaveAttribute("aria-pressed", "true");
    expect(price).toHaveValue("2.50");
    expect(amount).toHaveValue("3.10");
    expect(screen.queryByRole("dialog")).toBeNull();
    for (const action of [data.place, data.cancelOne, data.bulk, data.connect]) expect(action).not.toHaveBeenCalled();
  };
  const uncertain = () => {
    checkDraft();
    expect(list.queryByText(HISTORY.noWaiting)).toBeNull();
    expect(list.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
    expect(screen.queryByRole("button", { name: TERMINAL.bulk(1) })).toBeNull();
    expect(screen.queryByRole("button", { name: TERMINAL.marketCancel("Unit/VQ") })).toBeNull();
  };
  for (const attempt of [1, 2]) {
    uncertain();
    expect(list.getByRole("alert")).toHaveTextContent(LIST_STATE.failed);
    const retry = list.getByRole("button", { name: SHELL.tryAgain });
    if (attempt === 1) retry.focus();
    expect(retry).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(data.retryOrders).toHaveBeenCalledTimes(attempt);
    expect(data.retryOrders).toHaveBeenLastCalledWith({ cancelRefetch: false });
    data.ordersLoading = true;
    view.rerender(page());
    uncertain();
    expect(list.getByRole("status", { name: SHELL.loading })).toBeVisible();
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter} ");
    await user.click(retry);
    expect(data.retryOrders).toHaveBeenCalledTimes(attempt);
    data.ordersLoading = false;
    if (attempt === 2) {
      data.readFailed = false;
      if (outcome === "empty") data.orders = [];
    }
    view.rerender(page());
  }
  checkDraft();
  expect(list.queryByRole("alert")).toBeNull();
  expect(list.queryByRole("button", { name: SHELL.tryAgain })).toBeNull();
  expect(waiting).toHaveFocus();
  if (outcome === "empty") {
    expect(list.getByText(HISTORY.noWaiting)).toBeVisible();
    expect(list.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
  } else {
    expect(list.getByRole("button", { name: TERMINAL.cancel })).toBeEnabled();
    expect(list.queryByText(HISTORY.noWaiting)).toBeNull();
  }
  const announcement = screen.getByText(outcome === "empty" ? HISTORY.noWaiting : TERMINAL.waiting(1),
    { selector: '[aria-live="polite"]' });
  expect(announcement).toHaveAttribute("aria-atomic", "true");
  // Live updates after recovery must not repeat the announcement or retain an old count.
  data.orders = [ORDER, { ...ORDER, orderId: "62" }];
  view.rerender(page());
  expect(announcement).toBeEmptyDOMElement();
  expect(list.getAllByRole("button", { name: TERMINAL.cancel })).toHaveLength(2);
});

it("leaves a different list and its focus alone when a waiting retry finishes", async () => {
  data.readFailed = true;
  const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
    <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
  </MemoryRouter>;
  const view = render(page());
  await userEvent.click(screen.getByRole("button", { name: TERMS.advanced }));
  await userEvent.click(screen.getByRole("button", { name: SHELL.tryAgain }));
  data.ordersLoading = true;
  view.rerender(page());
  const history = screen.getByRole("button", { name: HISTORY.orderList });
  await userEvent.click(history);
  data.readFailed = false;
  data.ordersLoading = false;
  view.rerender(page());
  expect(history).toHaveFocus();
  expect(history).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(screen.getByRole("button", { name: TERMINAL.waitingTrades }));
  expect(screen.queryByText(TERMINAL.waiting(1), { selector: '[aria-live="polite"]' })).toBeNull();
  expect(screen.getByRole("button", { name: TERMINAL.cancel })).toBeEnabled();
  expect(data.retryOrders).toHaveBeenCalledTimes(1);
});

it("blocks uncertain waiting actions while paused and respects focus moved to the draft", async () => {
  data.readFailed = true;
  const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
    <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
  </MemoryRouter>;
  const view = render(page());
  await userEvent.click(screen.getByRole("button", { name: TERMS.advanced }));
  const panel = within(screen.getByRole("table", { name: TERMINAL.waitingTrades }).parentElement!);
  const retry = panel.getByRole("button", { name: SHELL.tryAgain });
  expect(retry).toHaveAccessibleDescription(LIST_STATE.failed);
  await userEvent.click(retry);
  data.readFailed = false;
  data.ordersPaused = true;
  view.rerender(page());
  expect(panel.getByRole("status")).toHaveTextContent(TERMINAL.tradesPaused);
  expect(retry).toHaveAccessibleDescription(TERMINAL.tradesPaused);
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute("aria-disabled", "true");
  expect(panel.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
  expect(screen.queryByRole("button", { name: TERMINAL.bulk(1) })).toBeNull();
  expect(screen.queryByRole("button", { name: TERMINAL.marketCancel("Unit/VQ") })).toBeNull();
  await userEvent.click(retry);
  expect(data.retryOrders).toHaveBeenCalledTimes(1);
  const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
  await userEvent.type(price, "2.050");
  data.ordersPaused = false;
  view.rerender(page());
  expect(price).toHaveFocus();
  expect(price).toHaveValue("2.050");
  expect(panel.getByRole("button", { name: TERMINAL.cancel })).toBeEnabled();
  expect(data.place).not.toHaveBeenCalled();
  expect(data.cancelOne).not.toHaveBeenCalled();
});

it("does not expose a read retry or cached orders to a disconnected trader", async () => {
  data.mainAddress = "";
  data.readFailed = true;
  await renderPro();
  const list = within(screen.getByRole("table", { name: TERMINAL.waitingTrades }).parentElement!);
  expect(list.getByText(LIST_STATE.disconnected)).toBeVisible();
  expect(list.queryByRole("button", { name: SHELL.tryAgain })).toBeNull();
  expect(list.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
  expect(data.retryOrders).not.toHaveBeenCalled();
});

it("keeps the four history choices and the unsent draft through waiting list changes", async () => {
  data.ordersLoading = true;
  const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
    <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
  </MemoryRouter>;
  const view = render(page());
  await userEvent.click(screen.getByRole("button", { name: TERMS.advanced }));
  const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "VQ") });
  await userEvent.type(price, "2.50");
  const tabs = within(screen.getByRole("group", { name: HISTORY.lists }));
  const waiting = tabs.getByRole("button", { name: TERMINAL.waitingTrades });
  const table = screen.getByRole("table", { name: TERMINAL.waitingTrades });
  const list = within(table.parentElement!);
  const check = () => {
    expect(tabs.getAllByRole("button").map(button => button.textContent)).toEqual([
      TERMINAL.waitingTrades, TERMINAL.orderHistory, TERMINAL.tradeHistory, TERMS.funds,
    ]);
    expect(waiting).toHaveAttribute("aria-pressed", "true");
    expect(price).toHaveValue("2.50");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(data.place).not.toHaveBeenCalled();
    expect(data.bulk).not.toHaveBeenCalled();
  };
  check();
  expect(list.getByRole("status", { name: SHELL.loading })).toBeVisible();
  const panel = table.parentElement!;
  expect.soft(panel).toHaveAttribute("data-waiting-state", "loading");
  expect.soft(list.getByRole("status", { name: SHELL.loading }).closest(".waiting-status")).not.toBeNull();
  expect(list.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
  data.ordersLoading = false;
  data.readFailed = true;
  view.rerender(page());
  check();
  expect(list.getByRole("alert")).toHaveTextContent(LIST_STATE.failed);
  expect.soft(panel).toHaveAttribute("data-waiting-state", "failed");
  expect.soft(list.getByRole("alert")).toHaveClass("waiting-status");
  expect(list.queryByText(HISTORY.noWaiting)).toBeNull();
  expect(list.queryByRole("button", { name: TERMINAL.cancel })).toBeNull();
  data.readFailed = false;
  data.orders = [];
  view.rerender(page());
  check();
  expect(list.getByText(HISTORY.noWaiting)).toBeVisible();
  expect.soft(panel).toHaveAttribute("data-waiting-state", "empty");
  expect.soft(list.getByText(HISTORY.noWaiting)).toHaveClass("waiting-status");
  expect(list.queryByRole("alert")).toBeNull();
  data.orders = [ORDER];
  view.rerender(page());
  check();
  expect(list.getByRole("button", { name: TERMINAL.cancel })).toBeEnabled();
  expect(panel).toHaveAttribute("data-waiting-state", "ready");
  expect(panel.querySelector(".waiting-status")).toBeNull();
  expect(list.queryByText(HISTORY.noWaiting)).toBeNull();
});

it("exposes the selected Advanced order list as the keyboard moves between lists", async () => {
  await renderPro();
  const waiting = screen.getByRole("button", { name: "Waiting trades" });
  const history = screen.getByRole("button", { name: HISTORY.orderList });
  const panel = screen.getByRole("table", { name: TERMINAL.waitingTrades }).parentElement!;
  expect(panel).not.toHaveAttribute("data-history-panel");
  expect.soft(waiting).toHaveAttribute("aria-pressed", "true");
  expect.soft(history).toHaveAttribute("aria-pressed", "false");
  waiting.focus();
  await userEvent.tab();
  expect(history).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect.soft(history).toHaveAttribute("aria-pressed", "true");
  expect.soft(panel).toHaveAttribute("data-history-panel", "orders");
  expect.soft(waiting).toHaveAttribute("aria-pressed", "false");
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  await userEvent.tab({ shift: true });
  await userEvent.keyboard("{Enter}");
  expect(waiting).toHaveFocus();
  expect(panel).not.toHaveAttribute("data-history-panel");
  expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
});

it("associates the Advanced waiting row with its six column headings", async () => {
  await renderPro();
  const table = within(screen.getByRole("table", { name: "Waiting trades" }));
  expect(table.getAllByRole("columnheader").map(el => el.textContent)).toEqual([
    "Pair", HISTORY.side, HISTORY.tradePrice, WAITING_TRADES.remaining, HISTORY.orderStatus, "Action",
  ]);
  const rows = table.getAllByRole("row");
  expect(rows).toHaveLength(2);
  const cells = within(rows[1]).getAllByRole("cell");
  expect(cells).toHaveLength(6);
  expect(cells[3]).toHaveTextContent("0.002");
  expect(within(cells[5]).getByRole("button", { name: "Cancel" })).toBeEnabled();
});

describe("Advanced recent trades", () => {
  const panel = () => within(screen.getByRole("region", { name: "Recent trades" }));

  it("keeps Recent trades discoverable across a failed read, retry, stale rows and recovery during grouping", async () => {
    data.deepError = data.tradesFailed = true;
    const page = () => <MemoryRouter initialEntries={["/trading/UnitVQ"]}>
      <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
    </MemoryRouter>;
    const view = render(page());
    await userEvent.click(screen.getByRole("button", { name: /advanced view/i }));
    const grouping = screen.getByRole("combobox", { name: TERMINAL.grouping });
    await userEvent.selectOptions(grouping, "100");
    const region = screen.getByRole("region", { name: TERMINAL.recentTrades });
    expect.soft(region).toHaveAttribute("data-recent-trades");
    expect.soft(panel().getByRole("heading")).toHaveClass("trade-focus-inset");
    expect.soft(panel().getByRole("button", { name: TERMINAL.checkTrades })).toHaveClass("trade-focus-inset");
    expect(panel().getByRole("alert")).toHaveTextContent(TERMINAL.tradesFailed);
    expect(panel().queryByText(TERMINAL.tradesEmpty)).toBeNull();
    const heading = panel().getByRole("heading");
    const reveal = vi.fn();
    heading.scrollIntoView = reveal;
    await userEvent.click(panel().getByRole("button", { name: TERMINAL.checkTrades }));
    expect(panel().getByRole("heading")).toHaveFocus();
    expect.soft(reveal).toHaveBeenCalledWith({ block: "center" });
    expect(data.refreshTrades).toHaveBeenCalledTimes(1);
    data.tradesFailed = false;
    data.trades = [{ price: 7.25, qty: 1 }];
    view.rerender(page());
    expect(panel().getByText("7.25")).toBeVisible();
    data.tradesFailed = true;
    view.rerender(page());
    expect(panel().getByRole("table")).toHaveAccessibleDescription(TERMINAL.tradesStale);
    expect(panel().getByRole("table")).toHaveAccessibleName(TERMINAL.recentTrades);
    const retry = panel().getByRole("button", { name: TERMINAL.checkTrades });
    retry.focus();
    await userEvent.keyboard("{Enter}");
    expect(data.refreshTrades).toHaveBeenCalledTimes(2);
    expect.soft(reveal).toHaveBeenCalledTimes(2);
    data.tradesFailed = false;
    view.rerender(page());
    expect(panel().queryByRole("alert")).toBeNull();
    expect(panel().getByRole("heading")).toHaveFocus();
    expect(region).toContainElement(panel().getByText("7.25"));
    expect(grouping).toHaveValue("100");
    expect(data.place).not.toHaveBeenCalled();
  });

  it("shows exact public trade amounts before rounded numbers and keeps malformed text unknown", async () => {
    data.markets = [{ ...MARKET, quotePrecision: 3, basePrecision: 2 }];
    data.trades = [
      { priceText: "9007199254740993.000001", qtyText: "0.000000000001", price: 9007199254740992, qty: 0 },
      { priceText: "bad", qtyText: "-5", price: 1, qty: 2 },
      { priceText: null, qtyText: null, price: 1, qty: 2 },
      { priceText: "0", qtyText: "0", price: 1, qty: 2 },
      { price: 1.25, qty: 2.5 },
    ];
    await renderPro();
    const rows = panel().getAllByRole("row").slice(1);
    expect(rows.map(row => within(row).getAllByRole("cell").map(cell => cell.textContent))).toEqual([
      ["9,007,199,254,740,993.000001", "0.000000000001"],
      [UNKNOWN_FIGURE, UNKNOWN_FIGURE],
      [UNKNOWN_FIGURE, UNKNOWN_FIGURE],
      ["0.000", "0.00"],
      ["1.250", "2.50"],
    ]);
  });

  it("keeps exact recent trade digit groups and direction even on stale rows", async () => {
    data.tradesFailed = true;
    data.trades = [
      { priceText: "9007199254740993.000001", qtyText: "0.000000000001", price: 1, qty: 2, price_change: -1 },
      { priceText: "1.25", qtyText: "4321.12345678", price_change: 1 },
      { price: 1234, qty: 12.34 },
      { priceText: null, qtyText: "bad", price: 100, qty: 100 },
      {},
    ];
    await renderPro();
    expect(panel().getByRole("table")).toHaveAccessibleDescription(panel().getByRole("alert").textContent!);
    const cells = panel().getAllByRole("cell");
    const expected = [
      ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"], ["0.", "000", "000", "000", "001"],
      ["1.25"], ["4,", "321.", "123", "456", "78"],
      ["1,", "234"], ["12.", "34"],
      [UNKNOWN_FIGURE], [UNKNOWN_FIGURE], [UNKNOWN_FIGURE], [UNKNOWN_FIGURE],
    ];
    expect(cells).toHaveLength(expected.length);
    expected.forEach((parts, i) => {
      expect(cells[i].textContent).toBe(parts.join(""));
      expect.soft(cells[i]).toHaveAccessibleName(parts.join(""));
      expect.soft(Array.from(cells[i].childNodes, node => node.nodeName === "WBR" ? "|" : node.textContent))
        .toEqual(parts.flatMap((part, n) => n ? ["|", part] : [part]));
    });
    expect(cells[0]).toHaveClass("text-down");
    expect(cells[2]).toHaveClass("text-up");
    expect(cells[4]).toHaveClass("text-text");
    expect(data.place).not.toHaveBeenCalled();
  });

  it.each([undefined, 2])("keeps legacy recent trade digits beyond precision %s", async precision => {
    data.markets = [{ ...MARKET, quotePrecision: precision, basePrecision: precision }];
    data.trades = [
      { price: 1e-8, amount: "9007199254740993.000001" },
      ["1234.567891", 0.000000451],
      { price: 1.5, qty: 0 },
      { price: Infinity, qty: "1e2" },
    ];
    await renderPro();
    const cells = panel().getAllByRole("cell");
    expect(cells.map(cell => cell.textContent)).toEqual([
      "0.00000001", "9,007,199,254,740,993.000001",
      "1,234.567891", "0.000000451",
      precision ? "1.50" : "1.5", precision ? "0.00" : "0",
      UNKNOWN_FIGURE, UNKNOWN_FIGURE,
    ]);
  });

  it("names recent trade columns with units and exposes only the latest twenty trades", async () => {
    data.trades = Array.from({ length: 21 }, (_, i) => ({ price: 100 - i, qty: i + 1 }));
    await renderPro();
    const table = panel().getByRole("table", { name: "Recent trades" });
    expect(table).toHaveAttribute("tabindex", "0");
    const columns = within(table).getAllByRole("columnheader");
    expect(columns).toHaveLength(2);
    expect(columns[0]).toHaveAccessibleName(/price.*VQ/i);
    expect(columns[1]).toHaveAccessibleName(/size.*Unit/i);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(21);
    expect(within(rows[1]).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["100", "1"]);
    expect(within(rows[20]).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["81", "20"]);
    table.focus();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(table).toHaveFocus();
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps each trade unit in its own wrapping group with its punctuation", async () => {
    data.markets = [{ ...MARKET, baseAsset: { ...MARKET.baseAsset, ticker: " WWWWWWWWWWWW " },
      quoteAsset: { ...MARKET.quoteAsset, ticker: " DOT " } }];
    data.trades = [{ price: 7.25, qty: 1 }];
    await renderPro();
    const table = within(panel().getByRole("table"));
    for (const [label, unit] of [["Price", "(DOT)"], ["Size", "(WWWWWWWWWWWW)"]]) {
      const heading = table.getByRole("columnheader", { name: label + " " + unit });
      expect(heading.textContent).toBe(label + " " + unit);
      expect(within(heading).getByText(unit)).toHaveClass("inline-block", "max-w-full", "break-all");
    }
  });

  it("formats a complete trade unit only when a ticker is known", () => {
    expect(TERMINAL.tradeUnit(" DOT ")).toBe("(DOT)");
    for (const ticker of [" ", null, undefined]) expect(TERMINAL.tradeUnit(ticker)).toBe("");
  });

  it("omits unavailable units and links the cached trade warning to the table", async () => {
    data.markets = [{ ...MARKET, baseAsset: { ...MARKET.baseAsset, ticker: " " },
      quoteAsset: { ...MARKET.quoteAsset, ticker: undefined } }];
    data.trades = [{ price: 7.25, qty: 1 }];
    data.tradesFailed = true;
    await renderPro();
    const table = panel().getByRole("table");
    expect(within(table).getAllByRole("columnheader").map(el => el.textContent)).toEqual(["Price", "Size"]);
    expect(table).toHaveAccessibleDescription(panel().getByRole("alert").textContent!);
    const retry = panel().getByRole("button", { name: /check trades/i });
    retry.focus();
    await userEvent.tab();
    expect(table).toHaveFocus();
  });

  it("reports an empty market only after a successful read", async () => {
    await renderPro();
    expect(panel().getByRole("status")).toHaveTextContent(/no recent trades/i);
    expect(panel().queryByRole("table")).toBeNull();
    expect(panel().queryByRole("alert")).toBeNull();
  });

  it("announces the first read without claiming there are no trades", async () => {
    data.tradesLoading = data.tradesFetching = true;
    await renderPro();
    expect(panel().getByRole("status")).toHaveTextContent(/reading recent trades/i);
    expect(panel().queryByText(/no recent trades/i)).toBeNull();
  });

  it("asks for a connection when the initial read is paused", async () => {
    data.tradesPaused = true;
    await renderPro();
    expect(panel().getByRole("status")).toHaveTextContent(/connection/i);
    expect(panel().queryByText(/no recent trades/i)).toBeNull();
  });

  it("keeps a successful background refresh quiet without hiding trades", async () => {
    data.trades = [{ price: 7.25, qty: 1 }];
    data.tradesFetching = true;
    await renderPro();
    expect(panel().getByText("7.25")).toBeVisible();
    expect(panel().queryByRole("status")).toBeNull();
    expect(panel().queryByRole("alert")).toBeNull();
  });

  it("identifies cached trades while the read waits for a connection", async () => {
    data.tradesPaused = true;
    data.trades = [{ price: 7.25, qty: 1 }];
    await renderPro();
    expect(panel().getByRole("status")).toHaveTextContent(/last check.*connection/i);
    expect(panel().getByText("7.25")).toBeVisible();
    expect(panel().queryByRole("button")).toBeNull();
  });

  it("offers a keyboard retry after failure without calling it empty", async () => {
    data.tradesFailed = true;
    await renderPro();
    expect(panel().getByRole("alert")).toHaveTextContent(/could not read recent trades/i);
    expect(panel().queryByText(/no recent trades/i)).toBeNull();
    const retry = panel().getByRole("button", { name: /check trades/i });
    retry.focus();
    await userEvent.keyboard("{Enter}");
    expect(panel().getByRole("heading", { name: "Recent trades" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(data.refreshTrades).toHaveBeenCalledTimes(1);
    expect(data.place).not.toHaveBeenCalled();
  });

  it("keeps old trades labelled during a retry and prevents duplicate reads", async () => {
    data.trades = [{ price: 7.25, qty: 1 }];
    data.tradesFailed = data.tradesFetching = true;
    await renderPro();
    expect(panel().getByText("7.25")).toBeVisible();
    expect(panel().getByRole("alert")).toHaveTextContent(/old|last check/i);
    expect(panel().getByRole("button", { name: /checking trades/i })).toBeDisabled();
  });
});

it("keeps the Advanced selector, recent trades and favourite actions readable without pink", async () => {
  data.trades = [{ price: 7.25, qty: 1 }];
  await renderPro();
  const selector = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
  expect.soft(selector).toHaveClass("trade-focus");
  const trades = screen.getByRole("table", { name: TERMINAL.recentTrades });
  expect.soft(trades).toHaveClass("trade-focus-inset");
  const finder = screen.getByRole("button", { name: MARKET_SWITCH.find });
  expect.soft(finder).toHaveClass("text-muted", "hover:text-text");
  await userEvent.click(finder);
  const results = within(screen.getByRole("group", { name: MARKET_SWITCH.find }));
  const star = results.getAllByRole("button", { pressed: false })[0];
  expect.soft(star).toHaveClass("text-muted", "hover:text-text");
  await userEvent.click(star);
  expect(data.toggle).toHaveBeenCalledOnce();
  await userEvent.keyboard("{Escape}");
  expect(finder).toHaveFocus();
});
