import { saveSkipAdvancedReview } from "@/lib/trade/orderReviewPreference";
import { scopedKey } from "@/config/activeNetwork";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AMOUNT_INPUT } from "@/copy/amountInput";
import { TERMINAL } from "@/copy/terminal";
import { HISTORY } from "@/copy/history";
import { TERMS } from "@/copy/terms";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { afterConnectPath } from "@/lib/connect/afterConnect";
import { defaultConfig } from "@orderbook/core/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Trade } from "./Trade";
import { Swap } from "./Swap";
import { BUY_COINS as B } from "@/copy/buyCoins";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { TRADE_VIEW as V } from "@/copy/tradeView";
import { TRADE_VIEW_KEY } from "@/lib/trade/viewPreference";
import { PRICE_DRAFT as P } from "@/copy/priceDraft";
import { PRICED_ORDER as L } from "@/copy/pricedOrder";
import { WAITING_TRADES as W } from "@/copy/waitingTrades";
vi.mock("@orderbook/core/hooks/useCancelRecovery", () => ({ useCancelRecovery: () => ({ attempts: [], loading: false, failed: false, action: null }) }));
vi.mock("@orderbook/core/hooks/useWaitingTrades", () => ({ useWaitingTrades: () => ({
  state: "empty", refresh: vi.fn(), query: { isFetching: false, data: { checkedAt: Date.now(), complete: true, rows: [] } },
}) }));

const state = vi.hoisted(() => ({ main: "wallet-a", key: "key-a", loading: false, failedList: false, cachedList: false, readMarkets: vi.fn(), deferUnlock: false, repeatResume: false,
  ask: "0.8", bookReady: true, balanceState: "ready", freeQuote: "120", simple: vi.fn(), place: vi.fn(), unlock: vi.fn() }));
vi.mock("@orderbook/core/hooks/venueQueries", () => ({ useTrader: () => ({ mainAddress: state.main, tradeAddress: state.key, pair: () => undefined }) }));
const market = { id: "native-local:7", name: "PDEX/USDT", baseAsset: { id: "native", ticker: "PDEX", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "USDT", decimal: 6 }, price_tick_size: 0.0001, qty_step_size: 0.1,
  minVolume: 5, minNotionalText: "5", makerFeeBps: 10, takerFeeBps: 20, last: "0.8",
  orderTerms: { lot: "100000000000", tick: "10", minNotional: "5000000" } };
const other = { ...market, id: "native-local:8", name: "PDEX/UNIT", quoteAsset: { id: "local:8", ticker: "UNIT", decimal: 6 } };
// These draft fixtures have no captured result target; balance behavior is
// exercised with the real query/component in ResultBalances.test.tsx.
vi.mock("@orderbook/core/hooks/useResultBalances", () => ({ useResultBalances: vi.fn() }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { mainAddress: state.main, tradeAddress: state.key },
}) }));
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: "open", ready: true, checking: false, canSubmit: () => true, refresh: vi.fn(),
}) }));
vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({
    list: state.cachedList ? [market, other] : state.loading ? [] : state.failedList ? [market] : [market, other], loading: state.loading,
    isError: state.failedList, retryMarkets: state.readMarkets,
  }),
  useFunds: () => ({ balances: [{ asset: market.quoteAsset, free: 120, freeText: state.freeQuote }, { asset: market.baseAsset, free: 50, freeText: "50" }],
    tradingBalanceState: state.balanceState, refreshTradingBalance: vi.fn() }),
  useSimpleBook: () => {
    const readCurrent = () => state.bookReady ? { asks: [[state.ask, "1000"]], bids: [["0.79", "1000"]] } : null;
    return { levels: readCurrent(), readCurrent, failed: !state.bookReady };
  },
  useBookLevels: () => ({ asks: [[state.ask, "1000"]], bids: [["0.79", "1000"]],
    readCurrent: () => state.bookReady ? { asks: [[state.ask, "1000"]], bids: [["0.79", "1000"]] } : null }),
  useOrderbook: () => ({ asks: [[0.8, 1000]], bids: [[0.79, 1000]] }),
  useRecentTrades: () => ({ list: [] }), useOpenOrders: () => ({ openOrders: [], isLoading: false, isError: false }),
  useSimpleOrder: () => ({ mutateAsync: state.simple, isPending: false }),
  useCreateOrder: () => ({ mutateAsync: state.place, isPending: false }),
  useCancelAllOrders: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/account/useIsConnected", () => ({ useIsConnected: () => !!state.main }));
vi.mock("@/lib/account/useSigningGate", async () => {
  const { useRef, useState } = await import("react");
  return { useSigningGate: () => {
    const [unlockFor, setUnlockFor] = useState<string | null>(null);
    const pending = useRef<(() => Promise<void>) | null>(null);
    return {
      run: async (action: () => Promise<void>) => { state.unlock();
        if (state.deferUnlock) { pending.current = action; setUnlockFor(state.key); } else await action();
      }, blocked: null, unlockFor, pair: undefined,
      onDismiss: () => { pending.current = null; setUnlockFor(null); },
      onUnlocked: async () => { const action = pending.current; pending.current = null; setUnlockFor(null);
        if (action && state.repeatResume) await Promise.all([action(), action()]); else await action?.(); },
    };
  } };
});
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: ({ open, onClose, onUnlocked }: any) => open ?
  <div><button onClick={onClose}>Cancel unlock</button><button onClick={onUnlocked}>Unlock test key</button></div> : null }));
vi.mock("@/components/trading/PriceChart", () => ({ PriceChart: () => null }));
vi.mock("@/features/simpleTrade/RecentPrices", () => ({ RecentPrices: () => null }));
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: () => null }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));

function Navigation() { const go = useNavigate(); return <>
  <button onClick={() => go(`/trading/${other.id}`)}>Other market</button>
  <button onClick={() => go("?view=simple")}>Simple URL</button>
</>; }
const skipKey = scopedKey("orderbook.skip-advanced-review.v1");
function openQuick() { localStorage.setItem(skipKey, "true"); return open(); }
function open(search = "") {
  const ui = () => <MemoryRouter initialEntries={[`/trading/${market.id}${search}`]}><Navigation />
    <Routes><Route path="/trading/:id" element={<Trade />} /></Routes></MemoryRouter>;
  const view = render(ui()); return { ...view, redraw: () => view.rerender(ui()) };
}
const toPro = () => userEvent.click(screen.getByRole("button", { name: TERMS.advanced, exact: true }));
const toSimple = () => userEvent.click(screen.getByRole("button", { name: TERMS.simple, exact: true }));
const enterPro = async () => {
  await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "0.8");
  await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12.3");
};
const startPrice = async () => {
  await userEvent.click(screen.getByRole("button", { name: P.title }));
  return within(screen.getByRole("dialog", { name: P.title }));
};
beforeEach(() => {
  state.failedList = false;
  state.cachedList = false;
  vi.resetAllMocks(); state.repeatResume = false; state.bookReady = true; state.ask = "0.8"; state.balanceState = "ready"; state.freeQuote = "120"; state.main = "wallet-a"; state.key = "key-a"; state.loading = false; state.deferUnlock = false;
  state.simple.mockResolvedValue({ orderId: 9, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base", outcome: "all" });
});

describe("trade drafts across views", () => {
  it("keeps cached alternatives usable and explains why the list needs a retry", async () => {
    state.cachedList = true;
    state.failedList = true;
    const view = open("?view=simple");
    const selector = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    expect(within(selector).getByRole("option", { name: other.name })).toBeInTheDocument();
    expect(selector).toBeEnabled();
    expect.soft(screen.queryByText(MARKET_SWITCH.failed)).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Retry market list" }));
    state.failedList = false;
    state.loading = true;
    view.redraw();
    expect(screen.getByText(MARKET_SWITCH.loading)).toBeVisible();
    expect(selector).toBeEnabled();
    expect(selector).toHaveValue(market.id);
  });

  it.each(["keyboard", "pointer"])("recovers a failed market list by %s without placing or losing either draft", async method => {
    const view = open("?view=simple");
    await userEvent.type(screen.getByRole("textbox"), "30");
    await toPro();
    await enterPro();
    state.failedList = true;
    view.redraw();
    expect.soft(screen.queryByText(MARKET_SWITCH.none)).toBeNull();
    expect.soft(screen.queryByText(MARKET_SWITCH.failed)).not.toBeNull();
    const retry = screen.getByRole("button", { name: "Retry market list" });
    retry.focus();
    if (method === "keyboard") await userEvent.keyboard("{Enter}");
    else await userEvent.click(retry);
    expect(state.readMarkets).toHaveBeenCalledTimes(1);
    state.failedList = false;
    state.loading = true;
    view.redraw();
    expect(screen.getByText(MARKET_SWITCH.loading)).toBeVisible();
    expect(screen.queryByText(MARKET_SWITCH.none)).toBeNull();
    state.loading = false;
    view.redraw();
    const selector = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    expect(selector).toHaveValue(market.id);
    expect(within(selector).getByRole("option", { name: other.name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry market list" })).toBeNull();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("0.8");
    await toSimple();
    expect(screen.getByRole("textbox")).toHaveValue("30");
    expect(state.simple).not.toHaveBeenCalled();
    expect(state.place).not.toHaveBeenCalled();
    expect(state.unlock).not.toHaveBeenCalled();
  });

  it("keeps view padding fixed while labels grow and keeps the current view on focus changes", async () => {
    open();
    const toggle = screen.getByRole("group", { name: V.title });
    const simple = within(toggle).getByRole("button", { name: TERMS.simple, exact: true });
    const advanced = within(toggle).getByRole("button", { name: TERMS.advanced, exact: true });
    await toPro();
    await userEvent.tab({ shift: true });
    expect(simple).toHaveFocus();
    expect(simple).toHaveAttribute("aria-pressed", "false");
    expect(advanced).toHaveAttribute("aria-pressed", "true");
    expect(advanced.parentElement).toHaveClass("[&>button]:py-[10px]", "[&>button]:min-h-[44px]", "[&>button]:text-[0.8125rem]");
  });

  it("names the views Simple and Advanced, never Pro (docs/UX.md 2)", () => {
    open();
    const toggle = screen.getByRole("group", { name: V.title });
    expect(within(toggle).getByRole("button", { name: TERMS.simple, exact: true })).toBeInTheDocument();
    expect(within(toggle).getByRole("button", { name: TERMS.advanced, exact: true })).toBeInTheDocument();
    expect(within(toggle).queryByRole("button", { name: "Pro", exact: true })).toBeNull();
  });

  it("opens a buy entry in Simple without changing a saved Pro preference or sending", async () => {
    localStorage.setItem(TRADE_VIEW_KEY, "pro");
    render(<MemoryRouter initialEntries={["/swap"]}><Routes>
      <Route path="/swap" element={<Swap />} /><Route path="/trading/:id" element={<Trade />} />
    </Routes></MemoryRouter>);
    await userEvent.click(screen.getByRole("link", { name: `${B.buy("PDEX")} ${B.spend("USDT")}` }));
    expect(screen.getByRole("button", { name: TERMS.simple, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("tab", { name: S.buy })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(localStorage.getItem(TRADE_VIEW_KEY)).toBe("pro");
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: S.buyButton("PDEX") }));
    const review = screen.getByRole("dialog", { name: S.reviewBuy("PDEX") });
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
    await userEvent.click(within(review).getByRole("button", { name: S.buyButton("PDEX") }));
    expect(state.unlock).toHaveBeenCalledTimes(1);
    expect(state.simple).toHaveBeenCalledTimes(1);
    expect(state.place).not.toHaveBeenCalled();
  });
  it("opens a bookmarked buy link without reading or writing the view preference", () => {
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("storage blocked"); });
    const write = vi.spyOn(Storage.prototype, "setItem");
    open("?view=simple");
    expect(screen.getByRole("tab", { name: S.buy })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(read.mock.calls.filter(([key]) => key === TRADE_VIEW_KEY)).toEqual([]);
    expect(write.mock.calls.filter(([key]) => key === TRADE_VIEW_KEY)).toEqual([]);
    expect(state.unlock).not.toHaveBeenCalled();
    read.mockRestore(); write.mockRestore();
  });
  it("does not reset a held Pro action when only the entry hint changes", async () => {
    state.deferUnlock = true; openQuick(); await toPro(); await enterPro();
    await userEvent.click(screen.getByRole("button", { name: S.buyButton("PDEX") }));
    expect(screen.getByRole("button", { name: "Unlock test key" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Simple URL" }));
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toBeDisabled();
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
    expect(state.place).toHaveBeenCalledTimes(1);
  });
  it("ignores unknown entry hints and keeps the saved view", () => {
    localStorage.setItem(TRADE_VIEW_KEY, "pro"); open("?view=buy-now");
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled();
  });
  it("places a chosen-price trade in Simple, then clears its amount without touching Advanced", async () => {
    open(); await toPro(); await enterPro(); await toSimple();
    await userEvent.type(screen.getByRole("textbox"), "30.01");
    const dialog = await startPrice();
    await userEvent.type(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), "0.8");
    await userEvent.click(dialog.getByRole("button", { name: L.review }));
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toBeDisabled();
    expect(state.simple).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: L.confirm }));
    await screen.findByRole("dialog", { name: L.resultTitle });
    expect(state.simple).toHaveBeenCalledWith(expect.objectContaining({ amount: "37.5", tif: "gtc" }));
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: S.done }));
    expect(screen.getByRole("textbox")).toHaveValue("");
    await toPro(); expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
  });
  it("suspends the waiting-trade reader while the chosen-price sheet is open", async () => {
    open(); await userEvent.click(screen.getByRole("button", { name: W.show }));
    expect(screen.getByText(W.empty)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: P.title }));
    expect(screen.queryByText(W.empty)).not.toBeInTheDocument();
    expect(screen.getByText(W.finish)).toBeInTheDocument();
  });
  it("reviews a buy budget in its own coin, then explicitly opens an exact Advanced limit draft", async () => {
    openQuick(); await userEvent.type(screen.getByRole("textbox"), "30.01");
    const dialog = await startPrice();
    expect(dialog.getByRole("textbox", { name: P.buyAmount("USDT") })).toHaveValue("30.01");
    await userEvent.type(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), "0.8");
    expect(dialog.getByText("37.5 PDEX")).toBeInTheDocument();
    expect(dialog.getByText("30 USDT")).toBeInTheDocument();
    expect(dialog.getByText("0.01 USDT")).toBeInTheDocument();
    expect(dialog.getByText(P.timing)).toBeInTheDocument();
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: P.apply }));
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("37.5");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveFocus();
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("0.8");
    expect(state.place).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ amount: "37.5", price: "0.8", side: "Bid", orderType: "LIMIT" }));
    await toSimple(); expect(screen.getByRole("textbox")).toHaveValue("30.01");
  });
  it("keeps the opposite Advanced draft on Back and after applying a handoff", async () => {
    open(); await toPro(); await enterPro(); await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    await toSimple(); await userEvent.click(screen.getByRole("tab", { name: S.sell }));
    await userEvent.type(screen.getByRole("textbox"), "12.35");
    let dialog = await startPrice();
    expect(dialog.getByText(L.advanced)).toBeVisible();
    expect(dialog.queryByText(L.replace)).toBeNull();
    await userEvent.type(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), "2");
    await userEvent.click(dialog.getByRole("button", { name: P.back }));
    expect(screen.getByRole("button", { name: P.title })).toHaveFocus();
    await toPro(); expect(screen.queryByRole("textbox", { name: /Price/ })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    await toSimple(); dialog = await startPrice();
    await userEvent.type(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), "2");
    expect(dialog.getByText("24.6 USDT")).toBeInTheDocument();
    expect(dialog.getByText("0.05 PDEX")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: P.apply }));
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("2");
    expect(screen.getByRole("button", { name: "Sell PDEX" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Buy", exact: true }));
    expect(screen.queryByRole("textbox", { name: /Price/ })).toBeNull();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(state.place).not.toHaveBeenCalled();
  });
  it.each(["amount", "price", "market type", "time in force", "post only", "expiry"] as const)(
    "warns before replacing the destination draft's %s alone", async field => {
      open(); await toPro();
      switch (field) {
        case "amount": await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12"); break;
        case "price": await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "0.8"); break;
        case "market type": await userEvent.click(screen.getByRole("button", { name: O.market, exact: true })); break;
        case "time in force": await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), "ioc"); break;
        case "post only": await userEvent.click(screen.getByRole("checkbox", { name: O.postOnly })); break;
        case "expiry": await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h"); break;
      }
      await toSimple();
      const dialog = await startPrice();
      expect(dialog.getByText(L.replace)).toBeVisible();
      expect(state.place).not.toHaveBeenCalled();
    },
  );
  it("keeps same-side sell terms on Back and replaces them on Use draft", async () => {
    open(); await toPro();
    await userEvent.click(screen.getByRole("button", { name: "Sell", exact: true }));
    await enterPro();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h");
    await toSimple();
    await userEvent.click(screen.getByRole("tab", { name: S.sell }));
    await userEvent.type(screen.getByRole("textbox"), "7");
    let dialog = await startPrice();
    expect(dialog.getByText(L.replace)).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: P.back }));
    await toPro();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(screen.getByRole("combobox", { name: O.expires })).toHaveValue("1h");
    await toSimple(); dialog = await startPrice();
    await userEvent.type(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), "2");
    await userEvent.click(dialog.getByRole("button", { name: P.apply }));
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("7");
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("2");
    expect(screen.getByRole("combobox", { name: O.expires })).toHaveValue("never");
    expect(state.place).not.toHaveBeenCalled();
  });
  it("keeps the handoff quiet when the destination draft is back at its defaults", async () => {
    open(); await toPro();
    const postOnly = screen.getByRole("checkbox", { name: O.postOnly });
    await userEvent.click(postOnly);
    await userEvent.click(postOnly);
    await toSimple();
    const dialog = await startPrice();
    expect(dialog.getByText(L.advanced)).toBeVisible();
    expect(dialog.queryByText(L.replace)).toBeNull();
  });
  it("keeps large amounts exact through Advanced submission", async () => {
    openQuick(); const dialog = await startPrice();
    fireEvent.change(dialog.getByRole("textbox", { name: P.buyAmount("USDT") }), { target: { value: "9007199254740993.04" } });
    fireEvent.change(dialog.getByRole("textbox", { name: P.price("PDEX", "USDT") }), { target: { value: "0.8" } });
    await userEvent.click(dialog.getByRole("button", { name: P.apply }));
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("11258999068426241.3");
    expect(screen.getByText("9,007,199,254,740,993.04 USDT")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ amount: "11258999068426241.3" }));
  });
  it("discards an open handoff on wallet or market changes", async () => {
    const view = open(); await startPrice(); state.main = "wallet-b"; view.redraw();
    expect(screen.queryByRole("dialog", { name: P.title })).not.toBeInTheDocument();
    await startPrice(); await userEvent.click(screen.getByRole("button", { name: "Other market" }));
    expect(screen.queryByRole("dialog", { name: P.title })).not.toBeInTheDocument();
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled();
  });
  it("keeps Back reachable when market details disappear during a handoff", async () => {
    const view = open(); await startPrice(); state.loading = true; view.redraw();
    const dialog = within(screen.getByRole("dialog", { name: P.title }));
    expect(dialog.getByText(P.detailsError)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: P.apply })).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: P.back }));
    expect(screen.queryByRole("dialog", { name: P.title })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toBeEnabled();
  });
  it("keeps an unsent draft while connecting the first wallet and adding its first key", async () => {
    state.main = ""; state.key = ""; const view = open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    state.main = "wallet-a"; view.redraw(); expect(screen.getByRole("textbox")).toHaveValue("30");
    state.key = "key-a"; view.redraw(); expect(screen.getByRole("textbox")).toHaveValue("30");
  });
  it("keeps view switching usable when storage writes fail", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const view = open(); await userEvent.type(screen.getByRole("textbox"), "30"); await toPro(); await enterPro();
    expect(screen.getByText(V.failed)).toBeInTheDocument();
    await toSimple(); expect(screen.getByRole("textbox")).toHaveValue("30");
    await toPro(); state.main = "wallet-b"; view.redraw();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(state.place).not.toHaveBeenCalled();
  });
  it("waits for the market to load before showing the saved Advanced view", async () => {
    localStorage.setItem(TRADE_VIEW_KEY, "pro"); state.loading = true; const view = open();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    state.loading = false; view.redraw(); expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
  });
  it("a late success for the old wallet does not erase the new wallet's draft", async () => {
    let finish!: () => void; state.place.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(undefined); }));
    const view = openQuick(); await toPro(); await enterPro(); await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    state.main = "wallet-b"; state.key = "key-b"; view.redraw();
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "7");
    await act(async () => finish());
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("7");
    expect(state.place).toHaveBeenCalledTimes(1);
  });
  it("preserves independent draft units, side, price and type through both switch controls", async () => {
    open(); await userEvent.type(screen.getByRole("textbox"), "30,5");
    await userEvent.click(screen.getByRole("button", { name: S.advanced }));
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    await enterPro(); await userEvent.click(screen.getByRole("button", { name: "Sell", exact: true }));
    await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    await toSimple(); expect(screen.getByRole("textbox")).toHaveValue("30,5");
    expect(screen.getByRole("tab", { name: S.buy })).toHaveAttribute("aria-selected", "true");
    await toPro(); expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(screen.queryByRole("textbox", { name: /Price/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sell PDEX" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Limit", exact: true }));
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("0.8");
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
  });

  it("remembers only the chosen view after remount, never amounts or prices", async () => {
    const view = open(); await toPro(); await enterPro(); view.unmount(); open();
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("");
    expect(Object.values(localStorage)).toEqual(["pro"]); expect(sessionStorage.length).toBe(0);
    expect(state.unlock).not.toHaveBeenCalled();
  });

  it("holds the Advanced draft while unlocking and allows switching after cancel", async () => {
    state.deferUnlock = true; openQuick(); await toPro(); await enterPro();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(screen.getByRole("button", { name: TERMS.simple, exact: true })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toBeDisabled();
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel unlock" }));
    await toSimple(); await toPro(); expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps Simple review intact while its unlock is open, then allows Back after dismissal", async () => {
    state.deferUnlock = true; open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const review = screen.getByRole("dialog");
    await userEvent.click(within(review).getByRole("button", { name: "Buy PDEX" }));
    expect(within(review).getByRole("button", { name: S.back })).toBeDisabled();
    fireEvent.keyDown(review, { key: "Escape" });
    expect(review).toBeInTheDocument(); expect(state.simple).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel unlock" }));
    expect(within(review).getByRole("button", { name: S.back })).toBeEnabled();
    await userEvent.click(within(review).getByRole("button", { name: S.back }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("30");
  });

  it("submits the unchanged Advanced draft once after unlock", async () => {
    state.deferUnlock = true; openQuick(); await toPro(); await enterPro();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    await userEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
    expect(state.place).toHaveBeenCalledTimes(1);
    expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ amount: "12.3", price: "0.8", side: "Bid", orderType: "LIMIT" }));
    expect(screen.getByRole("button", { name: TERMS.simple, exact: true })).toBeEnabled();
  });

  it.each(["wallet", "key", "market"])("clears both drafts when the %s changes", async (change) => {
    const view = open(); await userEvent.type(screen.getByRole("textbox"), "30"); await toPro(); await enterPro();
    if (change === "market") await userEvent.click(screen.getByRole("button", { name: "Other market" }));
    else { if (change === "wallet") state.main = "wallet-b"; else state.key = "key-b"; view.redraw(); }
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("");
    await toSimple(); expect(screen.getByRole("textbox")).toHaveValue("");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("finishes Simple review before switching views and keeps its draft on Back", async () => {
    open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(screen.getByRole("button", { name: TERMS.advanced, exact: true })).toBeDisabled();
    expect(screen.getByRole("button", { name: P.title })).toBeDisabled();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: S.back }));
    await toPro(); await toSimple(); expect(screen.getByRole("textbox")).toHaveValue("30");
    expect(state.simple).not.toHaveBeenCalled();
  });

  it.each([true, false])("holds the Advanced form through sending and clears only success (%s)", async (success) => {
    let finish!: () => void;
    state.place.mockImplementation(() => new Promise((resolve, reject) => { finish = () => success ? resolve(undefined) : reject(new Error("refused")); }));
    openQuick(); await toPro(); await enterPro(); await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(screen.getByRole("button", { name: TERMS.simple, exact: true })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: /Amount/ })).toBeDisabled();
    await act(async () => finish());
    await toSimple(); await toPro(); expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue(success ? "" : "12.3");
    expect(state.place).toHaveBeenCalledTimes(1);
  });
});

/*
 * Review of sprint 1, item 9. The market switcher leaves the market, which
 * resets drafts and held actions, so it is disabled while a trade step is open.
 */
describe("the market switcher during a trade step", () => {
  it("is disabled while an Advanced order waits for unlock, and usable again after", async () => {
    state.deferUnlock = true; openQuick(); await toPro(); await enterPro();
    const switcher = screen.getByRole("combobox", { name: MARKET_SWITCH.label });
    expect(switcher).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(switcher).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel unlock" }));
    expect(switcher).toBeEnabled();
  });
});

/*
 * Review 2026-11-18, 3.1 C5, end to end on the Trade screen. ConnectWallet's
 * finish() is `afterConnectPath` then navigate-if-not-null (its own tests drive
 * that through the real done screen). Mounting ConnectWallet here as well would
 * need its provider mocks, which disagree with this file's `@orderbook/core/hooks`
 * mock, so the connect is the same two steps this file already uses for a first
 * wallet and key, followed by the same decision ConnectWallet makes.
 */
function FinishConnect() {
  const go = useNavigate(); const { pathname } = useLocation();
  return <button onClick={() => { const next = afterConnectPath(pathname, defaultConfig.landingPageMarket); if (next) go(next); }}>Finish connect</button>;
}
function Where() { const { pathname, search } = useLocation(); return <output data-testid="where">{pathname + search}</output>; }

describe("connecting from a market", () => {
  it("keeps the typed amount and the market through a first connect", async () => {
    state.main = ""; state.key = "";
    const ui = () => <MemoryRouter initialEntries={[`/trading/${market.id}`]}>
      <Routes><Route path="/trading/:id" element={<><Trade /><FinishConnect /><Where /></>} /></Routes></MemoryRouter>;
    const view = render(ui());
    await userEvent.type(screen.getByRole("textbox"), "30");
    state.main = "wallet-a"; state.key = "key-a"; view.rerender(ui());
    await userEvent.click(screen.getByRole("button", { name: "Finish connect" }));
    expect(screen.getByTestId("where")).toHaveTextContent(`/trading/${market.id}`);
    expect(screen.getByRole("textbox")).toHaveValue("30");
  });
});

describe("an Advanced limit order's options", () => {
  it.each(["never", "1h"] as const)("keeps the chosen waiting order expiry on review for %s", async expiry => {
    open(); await toPro(); await enterPro();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), expiry);
    const now = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
      const review = within(screen.getByRole("dialog", { name: O.reviewTitle }));
      expect(review.getByText(O.expires)).toBeVisible();
      const expected = expiry === "never" ? O.expiries.never : new Date(now + 3_600_000).toLocaleString();
      expect(review.getByText(expected)).toBeVisible();
      expect(state.place).not.toHaveBeenCalled();
    } finally { clock.mockRestore(); }
  });

  it("explains that a waiting order can also end at its chosen expiry", async () => {
    open(); await toPro();
    const tif = screen.getByRole("combobox", { name: O.tif });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h");
    expect(tif).toHaveAccessibleDescription(/expir/i);
    expect(tif).toHaveAccessibleDescription(/cancel/i);
  });

  it.each(["ioc", "fok"] as const)("explains how to enable the disabled options for %s", async choice => {
    open(); await toPro();
    const tif = screen.getByRole("combobox", { name: O.tif });
    await userEvent.selectOptions(tif, choice);
    expect(tif).toHaveAccessibleDescription(choice === "ioc" ? /rest is cancelled/i : /in full.*not at all/i);
    expect(tif).toHaveAccessibleDescription(new RegExp(O.tifs.gtc));
    expect(tif).toHaveAccessibleDescription(new RegExp(O.postOnly));
    expect(tif).toHaveAccessibleDescription(/expir/i);
    await userEvent.selectOptions(tif, "gtc");
    expect(tif).not.toHaveAccessibleDescription(new RegExp(O.postOnly));
    expect(screen.getByRole("combobox", { name: O.expires })).toBeEnabled();
  });

  it.each(["ioc", "fok"] as const)("does not describe an immediate %s order as never expiring on review", async choice => {
    open(); await toPro(); await enterPro();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), choice);
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const review = within(screen.getByRole("dialog", { name: O.reviewTitle }));
    expect(review.getByText(O.tifs[choice])).toBeVisible();
    expect(review.queryByText(O.expiries.never)).not.toBeInTheDocument();
    expect(review.queryByText(O.expires)).not.toBeInTheDocument();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps decimal corrections and expiry selection in the draft even with quick placement enabled", async () => {
    openQuick(); await toPro();
    const price = screen.getByRole("textbox", { name: /Price/ });
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    const expiry = screen.getByRole("combobox", { name: O.expires });
    for (const [field, value, error] of [
      [price, "0.8000", AMOUNT_INPUT.price.format],
      [amount, "12.30", AMOUNT_INPUT.amount.format],
    ] as const) {
      expect(field).toHaveValue("");
      expect(field).toHaveAttribute("inputmode", "decimal");
      await userEvent.type(field, "1..2");
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(error);
      await userEvent.clear(field);
      await userEvent.type(field, value);
      expect(field).toHaveFocus();
      expect(field).not.toHaveAttribute("aria-invalid");
      expect(field).toHaveValue(value);
    }
    await userEvent.selectOptions(expiry, "10m");
    await userEvent.tab();
    expect(amount).toHaveFocus();
    expect(expiry).toHaveValue("10m");
    expect(expiry).toHaveAccessibleDescription(O.expiresHelp);
    expect(price).toHaveValue("0.8000");
    expect(amount).toHaveValue("12.30");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(state.unlock).not.toHaveBeenCalled();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("shows the full duration in a wrapping label while keeping one native choice and the unsent order", async () => {
    open(); await toPro(); await enterPro();
    const tif = screen.getByRole("combobox", { name: O.tif });
    const label = within(tif.closest("label")!);
    const post = screen.getByRole("checkbox", { name: O.postOnly });
    const expiry = screen.getByRole("combobox", { name: O.expires });
    await userEvent.click(post);
    await userEvent.selectOptions(expiry, "1h");
    expect(tif.tagName).toBe("SELECT");
    expect(within(tif).getAllByRole("option").map(option => option.textContent)).toEqual(Object.values(O.tifs));
    for (const choice of ["gtc", "ioc", "fok", "gtc"] as const) {
      await userEvent.selectOptions(tif, choice);
      expect(tif).toHaveFocus();
      expect(tif).toHaveAccessibleName(O.tif);
      expect(tif).toHaveAccessibleDescription(O.tifHelp[choice]);
      expect(tif).toHaveValue(choice);
      const selected = label.getByText(O.tifs[choice], { selector: "span" });
      expect(selected).toBeVisible();
      expect(selected).toHaveAttribute("aria-hidden", "true");
      // The painted label and chevron must reflow within the same native hit area.
      const surface = selected.parentElement!;
      expect.soft(surface).toHaveClass("duration-choice");
      expect(surface).toBe(tif.parentElement);
      expect(selected.nextElementSibling).toHaveAttribute("aria-hidden", "true");
      expect(tif).toHaveAttribute("aria-describedby", screen.getByText(O.tifHelp[choice]).id);
      for (const other of Object.values(O.tifs).filter(text => text !== O.tifs[choice])) {
        expect(label.queryByText(other, { selector: "span" })).toBeNull();
      }
      if (choice !== "gtc") {
        expect(post).toBeDisabled();
        expect(expiry).toBeDisabled();
        expect(post).not.toBeChecked();
        expect(expiry).toHaveValue("never");
      }
      expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("0.8");
      expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(state.place).not.toHaveBeenCalled();
    }
    expect(post).toBeEnabled();
    expect(expiry).toBeEnabled();
    expect(post).not.toBeChecked();
    expect(expiry).toHaveValue("never");
  });

  it("marks the current option explanations for notice placement without changing their descriptions", async () => {
    open(); await toPro();
    const duration = screen.getByRole("combobox", { name: O.tif });
    const post = screen.getByRole("checkbox", { name: O.postOnly });
    const expiry = screen.getByRole("combobox", { name: O.expires });
    await userEvent.click(post);
    await userEvent.selectOptions(expiry, "1h");
    for (const [control, text, kind] of [
      [duration, O.tifHelp.gtc, "duration"], [post, O.postOnlyHelp, "post"], [expiry, O.expiresHelp, "expiry"],
    ] as const) {
      expect(control).toHaveAccessibleDescription(text);
      expect.soft(screen.getByText(text)).toHaveAttribute("data-order-help", kind);
    }
    expect.soft(screen.getByText(O.tifHelp.gtc)).toHaveClass("max-lg:mb-[var(--duration-notice-space,0px)]");
    await userEvent.selectOptions(duration, "ioc");
    expect(screen.getByText(O.tifHelp.ioc)).toHaveAttribute("data-order-help", "duration");
    expect(screen.queryByText(O.postOnlyHelp)).not.toBeInTheDocument();
    expect(screen.queryByText(O.expiresHelp)).not.toBeInTheDocument();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("describes the selected time in force as it changes", async () => {
    open(); await toPro();
    const tif = screen.getByRole("combobox", { name: O.tif });
    for (const choice of ["gtc", "ioc", "fok"] as const) {
      await userEvent.selectOptions(tif, choice);
      expect(tif).toHaveAccessibleDescription(O.tifHelp[choice]);
    }
  });

  it("links post only and expiry help until a non-resting choice clears both", async () => {
    open(); await toPro();
    const post = screen.getByRole("checkbox", { name: O.postOnly });
    const expiry = screen.getByRole("combobox", { name: O.expires });
    await userEvent.click(post);
    await userEvent.selectOptions(expiry, "1h");
    expect(post).toHaveAccessibleDescription(O.postOnlyHelp);
    expect(expiry).toHaveAccessibleDescription(O.expiresHelp);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), "ioc");
    for (const control of [post, expiry]) {
      expect(control).toBeDisabled();
      expect(control).not.toHaveAttribute("aria-describedby");
    }
    expect(state.place).not.toHaveBeenCalled();
  });

  it("sends the time in force and post only chosen, and offers post only only to an order that rests", async () => {
    openQuick(); await toPro(); await enterPro();
    const postOnly = screen.getByRole("checkbox", { name: O.postOnly });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), "ioc");
    expect(postOnly).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenLastCalledWith(expect.objectContaining({ orderType: "LIMIT", tif: "ioc", postOnly: false }));
    // A sent order clears its amount and keeps its price and options.
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12.3");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), "gtc");
    await userEvent.click(postOnly);
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenLastCalledWith(expect.objectContaining({ orderType: "LIMIT", tif: "gtc", postOnly: true }));
  });

  it("sends none of them with a market order", async () => {
    openQuick(); await toPro(); await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    expect(screen.queryByRole("combobox", { name: O.tif })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "1");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const sent = state.place.mock.calls.at(-1)?.[0];
    expect(sent).toMatchObject({ orderType: "MARKET" });
    expect(sent).not.toHaveProperty("tif"); expect(sent).not.toHaveProperty("postOnly"); expect(sent).not.toHaveProperty("expiresAtMs");
  });

  it("sends an expiry counted from the moment of sending, and none for an order that cannot rest", async () => {
    openQuick(); await toPro(); await enterPro();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h");
    const sentAt = Date.now();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const expires = state.place.mock.calls.at(-1)?.[0].expiresAtMs as number;
    expect(expires - sentAt).toBeGreaterThanOrEqual(3_600_000 - 1000);
    expect(expires - sentAt).toBeLessThanOrEqual(3_600_000 + 60_000);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.tif }), "fok");
    expect(screen.getByRole("combobox", { name: O.expires })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12.3");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenLastCalledWith(expect.objectContaining({ tif: "fok", expiresAtMs: null }));
  });
});

describe("taking a Simple draft into a wallet browser", () => {
  it("offers the current market link without the amount and explains the file handoff", async () => {
    open(); await userEvent.type(screen.getByRole("textbox"), "1234.56");
    await userEvent.click(screen.getByText("Move a draft to your wallet browser"));
    expect((screen.getByRole("link", { name: /market link/i }) as HTMLAnchorElement).href)
      .toBe(window.location.origin + "/trading/native-local%3A7?view=simple");
    expect(screen.getByText(/file contains your trade amount/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Save draft file" })).toBeEnabled();
    expect(screen.getByLabelText("Open draft file")).toBeVisible();
    expect(state.simple).not.toHaveBeenCalled();
  });

  it("offers handoff only on the idle Simple form", async () => {
    open();
    expect(screen.getByText("Move a draft to your wallet browser")).toBeInTheDocument();
    await toPro();
    expect(screen.queryByText("Move a draft to your wallet browser")).toBeNull();
    await toSimple();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: S.buyButton("PDEX") }));
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.queryByText("Move a draft to your wallet browser")).toBeNull();
    expect(state.simple).not.toHaveBeenCalled();
  });
});

describe("Advanced order form essentials", () => {
  it("offers an amount correction for a share below the minimum and clears it on correction", async () => {
    openQuick(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const slider = screen.getByRole("slider", { name: O.share });
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(amount).toHaveValue("");
    expect(screen.getByText(O.smallShare)).toHaveTextContent(/enter an amount/i);
    expect(slider).toHaveAccessibleDescription(O.smallShare);
    await userEvent.click(screen.getByRole("button", { name: "25%" }));
    expect(amount).toHaveValue("15");
    expect(screen.queryByText(O.smallShare)).not.toBeInTheDocument();
    expect(slider).not.toHaveAttribute("aria-describedby");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("does not revive a rejected share after typing and clearing an amount", async () => {
    open(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const slider = screen.getByRole("slider", { name: O.share });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(O.smallShare)).toBeVisible();
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    await userEvent.type(amount, "10");
    await userEvent.clear(amount);
    expect(screen.queryByText(O.smallShare)).not.toBeInTheDocument();
    expect(slider).toHaveValue("0");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("leaves a zero share silent and announces the next invalid share", async () => {
    open(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const slider = screen.getByRole("slider", { name: O.share });
    fireEvent.change(slider, { target: { value: "25" } });
    fireEvent.change(slider, { target: { value: "0" } });
    expect(screen.queryByText(O.smallShare)).not.toBeInTheDocument();
    expect(slider).not.toHaveAttribute("aria-describedby");
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(O.smallShare)).toHaveAttribute("role", "status");
    expect(slider).toHaveAccessibleDescription(O.smallShare);
  });

  it("does not revive small share advice when prices return", async () => {
    const view = open(); await toPro();
    await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    const slider = screen.getByRole("slider", { name: O.share });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(O.smallShare)).toBeVisible();
    state.bookReady = false; view.redraw();
    state.bookReady = true; view.redraw();
    expect(slider).toBeEnabled();
    expect(screen.queryByText(O.smallShare)).not.toBeInTheDocument();
    expect(slider).toHaveValue("0");
  });

  it("withdraws small share advice when the current book is lost", async () => {
    const view = openQuick(); await toPro();
    await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    const slider = screen.getByRole("slider", { name: O.share });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(O.smallShare)).toBeVisible();
    state.bookReady = false; view.redraw();
    expect(slider).toBeDisabled();
    expect(screen.queryByText(O.smallShare)).not.toBeInTheDocument();
    expect(slider).not.toHaveAttribute("aria-describedby");
    expect(slider).toHaveValue("0");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps long figures exact with optional breaks at group boundaries in the unsent draft", async () => {
    state.freeQuote = "9007199254740993.123456";
    openQuick(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    await userEvent.type(amount, "1234567.1");

    const check = (label: string, groups: string[]) => {
      const figure = screen.getByText(label).nextElementSibling!;
      expect(figure.textContent).toBe(groups.join(""));
      expect.soft(figure.innerHTML.split("<wbr>")).toEqual(groups);
    };
    check(O.available, ["9,", "007,", "199,", "254,", "740,", "993.", "123", "456 USDT"]);
    check(O.limitValue, ["2,", "469,", "134.", "2 USDT"]);
    expect(amount).toHaveFocus();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps a typed quantity through unknown, zero and funded states and leaves a visible keyboard path", async () => {
    state.balanceState = "loading";
    const view = openQuick(); await toPro();
    const price = screen.getByRole("textbox", { name: /Price/ });
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    await userEvent.type(price, "2");
    await userEvent.type(amount, "3.1");
    const row = () => screen.getByText(O.available).parentElement;
    const group = screen.getByRole("group", { name: O.share });
    const controls = [...within(group).getAllByRole("button"), screen.getByRole("slider", { name: O.share })];
    expect(row()).toHaveTextContent(O.unknown);
    for (const control of controls) expect(control).toBeDisabled();
    state.balanceState = "ready";
    state.freeQuote = "0";
    view.redraw();
    expect(row()).toHaveTextContent("0 USDT");
    expect(row()).not.toHaveTextContent(O.unknown);
    for (const control of controls) expect(control).toBeDisabled();
    expect(amount).toHaveValue("3.1");
    state.freeQuote = "120";
    view.redraw();
    expect(row()).toHaveTextContent("120 USDT");
    expect(amount).toHaveFocus();
    for (const control of controls) {
      await userEvent.tab();
      expect(control).toHaveFocus();
      expect(control).toHaveClass("focus-visible:outline-2", "focus-visible:outline-text");
    }
    expect(amount).toHaveValue("3.1");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps the share slider visible to keyboard users after the last preset", async () => {
    openQuick(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    screen.getByRole("button", { name: "100%" }).focus();
    await userEvent.tab();
    const slider = screen.getByRole("slider", { name: O.share });
    expect(slider).toHaveFocus();
    expect(slider.className).toMatch(/focus-visible:(ring|outline)/);
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps the available figure, presets and slider together above the notice space", async () => {
    openQuick(); await toPro();
    const sizing = screen.getByText(O.available).closest("[data-order-sizing]");
    expect(sizing).not.toBeNull();
    expect(sizing).toContainElement(screen.getByRole("group", { name: O.share }));
    expect(sizing).toContainElement(screen.getByRole("slider", { name: O.share }));
    expect(sizing).not.toContainElement(screen.getByText(O.limitValue));
    expect(sizing).toHaveClass("gap-2", "max-lg:mb-[var(--sizing-notice-space,0px)]");
  });

  it("groups share choices and supports keyboard sizing without sending", async () => {
    openQuick(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const choices = within(screen.getByRole("group", { name: O.share }));
    for (const name of ["25%", "50%", "75%", "100%"]) {
      const button = choices.getByRole("button", { name });
      expect(button).toBeEnabled();
      expect(button.className).toMatch(/focus-visible:(ring|outline)/);
    }
    const half = choices.getByRole("button", { name: "50%" });
    half.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("30");
    expect(screen.getByRole("slider", { name: O.share })).toHaveAttribute("aria-valuetext", "50%");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps the focused duration visible as the full price appears without changing the draft", async () => {
    openQuick(); await toPro();
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "USDT") });
    const duration = screen.getByRole("combobox", { name: O.tif });
    const reveal = vi.fn();
    Object.defineProperty(duration, "scrollIntoView", { value: reveal });
    Object.defineProperties(price, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
    await userEvent.selectOptions(duration, "ioc");
    expect(reveal).not.toHaveBeenCalled();
    fireEvent.change(price, { target: { value: "2.50" } });
    expect(reveal).toHaveBeenCalledWith({ block: "nearest" });
    expect(duration).toHaveFocus();
    expect(duration).toHaveValue("ioc");
    expect(duration).toHaveAccessibleDescription(O.tifHelp.ioc);
    expect(price).toHaveValue("2.50");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps focus and the correction on Amount when the full price needs another line", async () => {
    openQuick(); await toPro();
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "USDT") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "PDEX") });
    const reveal = vi.fn();
    Object.defineProperty(amount, "scrollIntoView", { value: reveal });
    Object.defineProperties(price, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
    amount.focus();
    fireEvent.change(amount, { target: { value: "0" } });
    expect(reveal).not.toHaveBeenCalled();
    fireEvent.change(price, { target: { value: "2.000" } });
    expect(reveal).toHaveBeenCalledWith({ block: "nearest" });
    expect(amount).toHaveFocus();
    expect(amount).toHaveValue("0");
    expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.zero);
    expect(price).toHaveAccessibleDescription(O.fullPrice + " 2.000 USDT");
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps a clipped price exact and separate from the base quantity and validation", async () => {
    openQuick(); await toPro();
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "USDT") });
    const amount = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.orderAmount, "PDEX") });
    const exact = "0001234567890123.450000000000000001";
    for (const field of [price, amount]) {
      Object.defineProperties(field, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
      fireEvent.change(field, { target: { value: exact } });
    }
    expect(price).toHaveValue(exact);
    expect(price).toHaveAccessibleDescription(O.fullPrice + " " + exact + " USDT");
    expect(amount).toHaveAccessibleDescription(O.fullAmount + " " + exact + " PDEX");
    expect(screen.getByText(O.fullPrice)).toBeVisible();
    expect(price.closest("[data-order-amount]")).toBeNull();
    expect.soft(amount.closest("[data-order-amount]")).toContainElement(screen.getByText(O.fullAmount));
    expect(screen.getByText(O.fullPrice).closest("[data-order-help]")).toBeNull();
    expect.soft(screen.getByText(O.fullAmount).closest("[data-order-help]")).toHaveAttribute("data-order-help", "amount");
    expect(screen.getByText(exact + " USDT").innerHTML.split("<wbr>")).toEqual([
      "0", "001", "234", "567", "890", "123.", "450", "000", "000", "000", "000", "001 USDT",
    ]);
    for (const [value, message] of [[exact + "x", AMOUNT_INPUT.price.format], ["0", AMOUNT_INPUT.price.zero]]) {
      fireEvent.change(price, { target: { value } });
      expect(price).toHaveAccessibleDescription(message);
      expect(screen.queryByText(O.fullPrice)).not.toBeInTheDocument();
      expect(screen.getByText(exact + " PDEX")).toBeVisible();
    }
    const paste = "1." + "0".repeat(6000);
    fireEvent.change(price, { target: { value: paste } });
    expect(screen.getByText(paste + " USDT").querySelectorAll("wbr").length).toBeLessThan(100);
    expect(price).toHaveValue(paste);
    await userEvent.click(screen.getByRole("button", { name: O.market, exact: true }));
    expect(screen.queryByText(O.fullPrice)).not.toBeInTheDocument();
    expect(screen.getByText(exact + " PDEX")).toBeVisible();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("reveals the exact clipped book price without sending, even when review is off", async () => {
    state.ask = "9007199254740993.02";
    openQuick(); await toPro(); await enterPro();
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "USDT") });
    Object.defineProperties(price, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
    const ask = screen.getByRole("button", { name: TERMINAL.useAsk(state.ask, "USDT") });
    ask.focus();
    await userEvent.keyboard("{Enter}");
    expect(price).toHaveValue(state.ask);
    expect(screen.getByText(state.ask + " USDT", { exact: true })).toBeVisible();
    expect(price).toHaveAccessibleDescription(O.fullPrice + " " + state.ask + " USDT");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("preserves the clipped draft through review and sends only on explicit confirmation", async () => {
    open(); await toPro();
    const price = screen.getByRole("textbox", { name: TERMINAL.tradeColumn(HISTORY.tradePrice, "USDT") });
    Object.defineProperties(price, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
    const raw = "0000000000000000.8000";
    fireEvent.change(price, { target: { value: raw } });
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12.3");
    expect.soft(price).toHaveAccessibleDescription(O.fullPrice + " " + raw + " USDT");
    expect(screen.getByText(O.limitValue).parentElement).toHaveTextContent("9.84 USDT");
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: S.buyButton("PDEX") }));
    const review = within(screen.getByRole("dialog", { name: O.reviewTitle }));
    expect(review.getByText(O.limitValue).nextElementSibling).toHaveTextContent("9.84 USDT");
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(review.getByRole("button", { name: O.place }));
    expect(state.place).toHaveBeenCalledTimes(1);
    // Review already canonicalises leading zeros. The readout above keeps the unsent input intact.
    expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ price: "0.8000", amount: "12.3" }));
  });

  it("shows the complete unsent amount and unit when a keyboard share overflows the field", async () => {
    state.freeQuote = "18014398509481987.400001";
    openQuick(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    // Simulate a narrow entry. The browser suite covers real font and field widths.
    Object.defineProperties(amount, {
      clientWidth: { get: () => 120 },
      scrollWidth: { get: () => Math.max(120, (amount as HTMLInputElement).value.length * 12) },
    });
    const all = screen.getByRole("button", { name: "100%" });
    all.focus();
    await userEvent.keyboard("{Enter}");
    expect(all).toHaveFocus();
    expect(amount).toHaveValue("9007199254740993.7");
    expect(screen.getByText("9007199254740993.7 PDEX", { exact: true })).toBeVisible();
    expect(amount).toHaveAccessibleDescription(/9007199254740993\.7 PDEX/);
    await userEvent.clear(amount);
    await userEvent.type(amount, "3.1");
    expect(screen.queryByText("9007199254740993.7 PDEX")).not.toBeInTheDocument();
    expect(amount).toHaveValue("3.1");
    expect(amount).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps decimal groups in the full amount and never presents invalid text as a quantity", async () => {
    openQuick(); await toPro();
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    Object.defineProperties(amount, { clientWidth: { value: 120 }, scrollWidth: { value: 320 } });
    const exact = "0001234567890123.450000000000000001";
    fireEvent.change(amount, { target: { value: exact } });
    const full = screen.getByText(exact + " PDEX");
    expect(full.innerHTML.split("<wbr>")).toEqual([
      "0", "001", "234", "567", "890", "123.", "450", "000", "000", "000", "000", "001 PDEX",
    ]);
    fireEvent.change(amount, { target: { value: exact + "x" } });
    expect(amount).toHaveAccessibleDescription(AMOUNT_INPUT.amount.format);
    expect.soft(screen.getByText(AMOUNT_INPUT.amount.format)).toHaveAttribute("data-order-help", "amount");
    expect(screen.queryByText("Full amount")).not.toBeInTheDocument();
    fireEvent.change(amount, { target: { value: "" } });
    expect(amount).not.toHaveAttribute("aria-describedby");
    expect(document.querySelector('[data-order-help="amount"]')).toBeNull();
    expect(amount.closest("[data-order-amount]")).not.toBeNull();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("keeps a very long decimal paste exact without creating thousands of break elements", async () => {
    openQuick(); await toPro();
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    Object.defineProperties(amount, { clientWidth: { value: 120 }, scrollWidth: { value: 8000 } });
    const exact = "1." + "0".repeat(6000);
    fireEvent.change(amount, { target: { value: exact } });
    const full = screen.getByText(exact + " PDEX");
    expect(full.querySelectorAll("wbr").length).toBeLessThan(100);
    expect(amount).toHaveValue(exact);
    expect(state.place).not.toHaveBeenCalled();
  });

  it("sizes a draft with each chip and slider and sends exact text only on explicit submit", async () => {
    state.freeQuote = "18014398509481987.400001";
    openQuick(); await toPro();
    expect(screen.getByText("18,014,398,509,481,987.400001 USDT")).toBeVisible();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    for (const [share, qty] of [[25, "2251799813685248.4"], [50, "4503599627370496.8"], [75, "6755399441055745.2"], [100, "9007199254740993.7"]] as const) {
      await userEvent.click(screen.getByRole("button", { name: share + "%" }));
      expect(amount).toHaveValue(qty);
    }
    const slider = screen.getByRole("slider", { name: "Share of funds" });
    fireEvent.change(slider, { target: { value: "10" } });
    expect(amount).toHaveValue("900719925474099.3");
    expect(slider).toHaveValue("10");
    expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ amount: "900719925474099.3", price: "2" }));
  });
  it.each([
    [O.maker, O.makerHelp, "0.1%"],
    [O.taker, O.takerHelp, "0.2%"],
  ])("explains %s beside the rate without relying on hover", async (label, explanation, rate) => {
    open(); await toPro(); await enterPro();
    const group = screen.getByRole("group", { name: label });
    expect(group).toHaveAccessibleDescription(explanation);
    expect(within(group).getByText(rate)).toBeVisible();
    expect(within(group).getByText(explanation)).toBeVisible();
    expect(within(group).getByText(label)).not.toHaveAttribute("title");
    expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("12.3");
    expect(state.place).not.toHaveBeenCalled();
  });

  it.each([
    [O.limit, O.limitValue, O.estimatedValue],
    [O.market, O.estimatedValue, O.limitValue],
  ])("uses the same %s value label in the draft and review", async (kind, label, otherLabel) => {
    open(); await toPro(); await enterPro();
    if (kind === O.market) await userEvent.click(screen.getByRole("button", { name: O.market, exact: true }));
    expect(screen.getByText(label).parentElement).toHaveTextContent("9.84 USDT");
    expect(screen.queryByText(otherLabel)).not.toBeInTheDocument();
    expect(screen.queryByText("Total")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const review = within(screen.getByRole("dialog", { name: O.reviewTitle }));
    expect(review.getByText(label).nextElementSibling).toHaveTextContent("9.84 USDT");
    expect(review.queryByText(otherLabel)).not.toBeInTheDocument();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("distinguishes an empty market draft from an unavailable whole-order estimate", async () => {
    open(); await toPro();
    expect(screen.getByText(O.limitValue).nextElementSibling).toHaveTextContent(/^-/);
    await userEvent.click(screen.getByRole("button", { name: O.market, exact: true }));
    const value = () => screen.getByText(O.estimatedValue).nextElementSibling;
    expect(value()).toHaveTextContent(/^-/);
    const amount = screen.getByRole("textbox", { name: /Amount/ });
    await userEvent.type(amount, "1001");
    expect(value()).toHaveTextContent(O.unknown);
    expect(screen.getByText(O.noQuote)).toBeVisible();
    await userEvent.clear(amount);
    expect(value()).toHaveTextContent(/^-/);
    await userEvent.type(amount, "10");
    expect(value()).toHaveTextContent("8 USDT");
    expect(screen.queryByText(O.noQuote)).not.toBeInTheDocument();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("shows both rates and the applicable fee estimates, switching the paying and received coins", async () => {
    open(); await toPro(); await enterPro();
    const line = (name: string) => screen.getByText(name, { exact: true }).parentElement!;
    expect(line("Maker rate")).toHaveTextContent("0.1%");
    expect(line("Taker rate")).toHaveTextContent("0.2%");
    expect(line("Est. maker fee")).toHaveTextContent("0.0123 PDEX");
    expect(line("Est. taker fee")).toHaveTextContent("0.0246 PDEX");
    await userEvent.click(screen.getByRole("checkbox", { name: O.postOnly }));
    expect(screen.queryByText("Est. taker fee")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Sell", exact: true }));
    expect(line(TERMS.readyToTrade)).toHaveTextContent("50 PDEX");
    await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    expect(screen.queryByText("Est. maker fee")).toBeNull();
    expect(line("Est. taker fee")).toHaveTextContent("0.019434 USDT");
    expect(line(O.estimatedValue)).toHaveTextContent("9.717 USDT");
    expect(state.place).not.toHaveBeenCalled();
  });
  it("withholds stale funds and disables sizing after a failed refresh", async () => {
    state.balanceState = "failed";
    open(); await toPro();
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
    expect(screen.getByText(TERMS.readyToTrade).parentElement).toHaveTextContent("Unknown");
    expect(screen.getByRole("button", { name: "100%" })).toBeDisabled();
    expect(screen.getByRole("slider")).toBeDisabled();
  });
});

it("recalculates the slider share after the book moves without resizing a market draft", async () => {
  const view = open(); await toPro();
  await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
  await userEvent.click(screen.getByRole("button", { name: "50%" }));
  expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("75");
  state.ask = "1.6"; view.redraw();
  expect(screen.getByRole("slider")).toHaveValue("100");
  expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("75");
  expect(state.place).not.toHaveBeenCalled();
});

describe("Advanced order approval", () => {
  const buy = () => screen.getByRole("button", { name: "Buy PDEX", exact: true });
  const sheet = () => within(screen.getByRole("dialog", { name: "Check your order" }));
  const confirm = () => sheet().getByRole("button", { name: "Place order" });
  it("retires the book notice on review and keeps the chosen terms on Back", async () => {
    open(); await toPro();
    await userEvent.click(screen.getByRole("button", { name: "Market" }));
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "12.3");
    await userEvent.click(screen.getByRole("button", { name: "Use ask price 0.8 USDT" }));
    const notice = screen.getByText(/limit/i, { selector: '[aria-live="polite"]' });
    await userEvent.click(buy());
    expect(sheet().getByText("0.8 USDT")).toBeVisible();
    expect(notice).toBeEmptyDOMElement();
    await userEvent.click(sheet().getByRole("button", { name: "Back" }));
    expect(notice).toBeEmptyDOMElement();
    expect(screen.getByDisplayValue("12.3")).toBeVisible();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("reviews exact terms, options, fee and expiry before one explicit placement", async () => {
    open(); await toPro(); await enterPro();
    await userEvent.click(screen.getByRole("checkbox", { name: O.postOnly }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: O.expires }), "1h");
    const now = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      await userEvent.click(buy());
      expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled();
      for (const text of ["Limit", "Buy PDEX", "12.3 PDEX", "0.8 USDT", "9.84 USDT", "0.0123 PDEX", O.tifs.gtc, O.postOnly])
        expect(sheet().getByText(text, { exact: true })).toBeVisible();
      clock.mockReturnValue(now + 20_000);
      const button = confirm(); fireEvent.click(button); fireEvent.click(button);
      await act(async () => {});
      expect(state.place).toHaveBeenCalledTimes(1);
      expect(state.place).toHaveBeenCalledWith(expect.objectContaining({ amount: "12.3", price: "0.8", postOnly: true,
        tif: "gtc", expiresAtMs: now + 3_600_000 }));
    } finally { clock.mockRestore(); }
  });
  it("keeps review actions touch sized through stale review and Back", async () => {
    state.key = "";
    const view = open(); await toPro(); await enterPro(); await userEvent.click(buy());
    expect.soft(confirm()).toHaveClass("min-h-[44px]");
    const back = sheet().getByRole("button", { name: "Back" });
    expect.soft(back).toHaveClass("min-h-[44px]");
    state.key = "new-key"; view.redraw();
    expect.soft(sheet().getByRole("button", { name: O.refreshReview })).toHaveClass("min-h-[44px]");
    await userEvent.click(back);
    expect(screen.getByDisplayValue("12.3")).toBeVisible();
    expect(state.place).not.toHaveBeenCalled();
  });

  it("returns to the same draft on Back and never enables skipping Simple review", async () => {
    open(); await toPro(); await enterPro(); await userEvent.click(buy());
    await userEvent.click(sheet().getByRole("button", { name: "Back" }));
    expect(screen.getByDisplayValue("12.3")).toBeVisible(); expect(state.unlock).not.toHaveBeenCalled();
    localStorage.setItem(skipKey, "true"); await toSimple();
    await userEvent.type(screen.getByRole("textbox"), "30"); await userEvent.click(buy());
    expect(screen.getByRole("dialog")).toBeVisible(); expect(state.simple).not.toHaveBeenCalled();
  });
  it.each(["market", "age", "rules", "revoked shortcut"])("requires a new review after %s changes during unlock", async reason => {
    state.deferUnlock = true;
    const view = reason === "revoked shortcut" ? openQuick() : open();
    await toPro(); await enterPro();
    if (reason === "market") await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    const now = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const previous = market.takerFeeBps;
    try {
      await userEvent.click(buy());
      if (reason !== "revoked shortcut") await userEvent.click(confirm());
      if (reason === "market") state.ask = "0.9";
      if (reason === "age") clock.mockReturnValue(now + 60_000);
      if (reason === "rules") market.takerFeeBps++;
      if (reason === "revoked shortcut") localStorage.removeItem(skipKey);
      view.redraw(); await userEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
      expect(state.place).not.toHaveBeenCalled();
      expect(sheet().getByRole("alert")).toBeVisible();
      await userEvent.click(sheet().getByRole("button", { name: "Review again" }));
      expect(state.place).not.toHaveBeenCalled();
      if (reason === "market") {
        expect(sheet().getByText("Market", { exact: true })).toBeVisible();
        expect(sheet().getByText("11.07 USDT")).toBeVisible();
      }
      state.deferUnlock = false; await userEvent.click(confirm());
      expect(state.place).toHaveBeenCalledTimes(1);
    } finally { market.takerFeeBps = previous; clock.mockRestore(); }
  });
  it("requires a current full-book estimate even when Advanced review is skipped", async () => {
    state.bookReady = false; const view = openQuick(); await toPro(); await enterPro();
    await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
    expect(buy()).toBeDisabled(); expect(screen.getByText("A current price for the whole order is needed.")).toBeVisible();
    state.bookReady = true; view.redraw(); expect(buy()).toBeEnabled();
  });
});

it("withdraws the market total, fee and sizing controls together when the book read fails", async () => {
  const view = open(); await toPro(); await enterPro();
  await userEvent.click(screen.getByRole("button", { name: "Market", exact: true }));
  expect(screen.getByText(O.estimatedValue).parentElement).toHaveTextContent("9.84 USDT");
  state.bookReady = false; view.redraw();
  expect(screen.getByText(O.estimatedValue).parentElement).not.toHaveTextContent("9.84");
  expect(screen.getByText(O.estimatedValue).parentElement).toHaveTextContent(O.unknown);
  expect(screen.getByText("Est. taker fee").parentElement).toHaveTextContent("Unknown");
  expect(screen.getByRole("slider")).toBeDisabled();
});

it("requires fresh review when a device key is first selected for an open approval", async () => {
  state.key = ""; const view = open(); await toPro(); await enterPro();
  await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
  state.key = "new-key"; view.redraw();
  const modal = within(screen.getByRole("dialog", { name: "Check your order" }));
  expect(modal.getByRole("button", { name: "Review again" })).toBeVisible();
  expect(state.place).not.toHaveBeenCalled();
});

it("consumes one approval once even if two unlock callbacks resume together", async () => {
  state.deferUnlock = true; state.repeatResume = true;
  open(); await toPro(); await enterPro();
  await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Place order" }));
  await userEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
  expect(state.place).toHaveBeenCalledTimes(1);
});

const shortcutHelp = () => screen.getByText(/B selects Buy/);

it("updates shortcut help when Settings changes with an amount focused", async () => {
  open(); await toPro(); await enterPro();
  const amount = screen.getByRole("textbox", { name: /Amount/ });
  act(() => { saveSkipAdvancedReview(true); });
  expect(amount).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(state.place).not.toHaveBeenCalled();
  expect(shortcutHelp()).toHaveTextContent(/outside .*controls/i);
  expect(shortcutHelp()).toHaveTextContent(/Enter sends .*without review/i);
  act(() => { saveSkipAdvancedReview(false); });
  expect(shortcutHelp()).toHaveTextContent(/Enter opens .*review/i);
  expect(amount).toHaveValue("12.3");
});

it("retires Enter placement guidance when the wallet disconnects", async () => {
  const view = openQuick(); await toPro();
  expect(shortcutHelp()).toHaveTextContent(/Enter sends the order without review/i);
  state.main = ""; state.key = ""; view.redraw();
  expect(shortcutHelp()).not.toHaveTextContent(/Enter (sends|opens)/i);
  expect(shortcutHelp()).toHaveTextContent(/on a book price/i);
});

it("explains that Enter opens review by default", async () => {
  open(); await toPro(); await enterPro();
  (document.activeElement as HTMLElement).blur();
  const help = shortcutHelp();
  fireEvent.keyDown(document.body, { key: "Enter" });
  expect(screen.getByRole("dialog", { name: "Check your order" })).toBeVisible();
  expect(state.place).not.toHaveBeenCalled();
  expect(help).toHaveTextContent(/Enter opens .*review/i);
  expect(help).not.toHaveTextContent(/Enter (submits|sends)/i);
});

it("warns that Enter sends without review only while skipping is enabled", async () => {
  openQuick(); await toPro(); await enterPro();
  (document.activeElement as HTMLElement).blur();
  const help = shortcutHelp();
  await act(async () => { fireEvent.keyDown(document.body, { key: "Enter" }); });
  expect(state.place).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog", { name: "Check your order" })).toBeNull();
  expect(help).toHaveTextContent(/Enter sends .*without review/i);
  localStorage.removeItem(skipKey);
  act(() => { window.dispatchEvent(new Event("storage")); });
  expect(shortcutHelp()).toHaveTextContent(/Enter opens .*review/i);
  expect(shortcutHelp()).not.toHaveTextContent(/without review/i);
});

it("distinguishes Enter on a book price from the send shortcut", async () => {
  openQuick(); await toPro(); await enterPro();
  const row = screen.getByRole("button", { name: "Use ask price 0.8 USDT" });
  fireEvent.change(screen.getByRole("textbox", { name: /Price/ }), { target: { value: "0.7" } });
  row.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("0.8");
  expect(state.place).not.toHaveBeenCalled();
  expect(shortcutHelp()).toHaveTextContent(/on a book price, Enter .*price/i);
});

it("routes Advanced shortcuts through the active draft and review, yielding to typing, controls and dialogs", async () => {
  open(); await toPro(); await enterPro();
  const amount = screen.getByRole("textbox", { name: /Amount/ });
  fireEvent.keyDown(amount, { key: "Escape" });
  fireEvent.keyDown(amount, { key: "s" });
  expect(amount).toHaveValue("12.3");
  const buy = screen.getByRole("button", { name: "Buy PDEX" });
  buy.focus(); fireEvent.keyDown(buy, {key:"s"});
  expect(buy).toBeEnabled(); buy.blur();
  for (const options of [{ctrlKey:true},{altKey:true},{metaKey:true},{repeat:true},{isComposing:true}]) {
    fireEvent.keyDown(document.body, { key:"s", ...options });
    expect(screen.getByRole("button", { name:"Buy PDEX" })).toBeEnabled();
  }
  fireEvent.keyDown(document.body, {key:"s"});
  expect(screen.getByRole("button", {name:"Sell PDEX"})).toBeEnabled();
  fireEvent.keyDown(document.body, {key:"B"});
  fireEvent.keyDown(document.body, {key:"Enter"});
  expect(screen.getByRole("dialog")).toHaveTextContent("Buy PDEX");
  fireEvent.keyDown(document.body, {key:"Enter"});
  expect(state.place).not.toHaveBeenCalled();
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button",{name:"Back"}));
  (document.activeElement as HTMLElement)?.blur();
  fireEvent.keyDown(document.body, {key:"Escape"});
  expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: /Price/ })).toHaveValue("");
});

it("leaves shortcuts to a focused custom control and its descendants", async () => {
  open(); await toPro(); await enterPro();
  const control = document.createElement("div");
  control.tabIndex = 0; control.setAttribute("role","switch");
  const child = control.appendChild(document.createElement("span"));
  document.body.append(control); control.focus();
  try {
    fireEvent.keyDown(child, {key:"Escape"});
    expect(screen.getByRole("textbox",{name:/Amount/})).toHaveValue("12.3");
  } finally { control.remove(); }
});

it.each(["review", "confirm", "unlock"])("requires fresh Simple prices at %s even before the next render", async point => {
  state.deferUnlock = true;
  const view = open("?view=simple");
  await userEvent.type(screen.getByRole("textbox"), "30");
  const buy = () => screen.getByRole("button", { name: S.buyButton("PDEX") });
  if (point === "review") state.bookReady = false;
  await userEvent.click(buy());
  if (point !== "review") {
    if (point === "confirm") state.bookReady = false;
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: S.buyButton("PDEX") }));
    if (point === "unlock") {
      state.bookReady = false;
      await userEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
    }
  }
  expect.soft(state.simple).not.toHaveBeenCalled();
  expect.soft(state.unlock).toHaveBeenCalledTimes(point === "unlock" ? 1 : 0);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("textbox")).toHaveValue("30");
  expect(screen.getByText(S.pricesUnavailable)).toBeVisible();
  state.ask = "2";
  state.bookReady = true;
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
  await userEvent.click(buy());
  expect(within(screen.getByRole("dialog")).getByText(S.about("29.6", "USDT"))).toBeVisible();
  expect(state.simple).not.toHaveBeenCalled();
});

it.each([false, true])("retires a Simple approval across a price outage, with pending unlock %s", async unlocking => {
  state.deferUnlock = unlocking;
  const view = open("?view=simple");
  await userEvent.type(screen.getByRole("textbox"), "30");
  const label = S.buyButton("PDEX");
  await userEvent.click(screen.getByRole("button", { name: label }));
  const review = screen.getByRole("dialog");
  if (unlocking) await userEvent.click(within(review).getByRole("button", { name: label }));
  state.bookReady = false;
  view.redraw();
  expect.soft(screen.queryByRole("dialog")).toBeNull();
  expect.soft(screen.queryByRole("button", { name: "Unlock test key" })).toBeNull();
  expect(screen.getByText(S.pricesUnavailable)).toBeVisible();
  state.ask = "2";
  state.bookReady = true;
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("textbox")).toHaveValue("30");
  await userEvent.click(screen.getByRole("button", { name: label }));
  expect(within(screen.getByRole("dialog")).getByText(S.about("29.6", "USDT"))).toBeVisible();
  expect(state.simple).not.toHaveBeenCalled();
});

it("reviews the latest Simple quote when the price changes before the next render", async () => {
  open("?view=simple");
  await userEvent.type(screen.getByRole("textbox"), "30");
  const buy = screen.getByRole("button", { name: S.buyButton("PDEX") });
  state.ask = "2";
  await userEvent.click(buy);
  expect(within(screen.getByRole("dialog")).getByText(S.about("29.6", "USDT"))).toBeVisible();
  expect(state.simple).not.toHaveBeenCalled();
});

it("uses the Advanced share slider without a pink action fill or a changed amount", async () => {
  openQuick();
  await toPro();
  await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "2");
  const slider = screen.getByRole("slider", { name: O.share });
  expect.soft(slider).toHaveClass("order-share", "advanced-sizing-control");
  expect.soft(slider).not.toHaveClass("accent-accent");
  fireEvent.change(slider, { target: { value: "25" } });
  expect(slider).toHaveAttribute("aria-valuetext", "25%");
  expect(screen.getByRole("textbox", { name: /Amount/ })).toHaveValue("15");
  expect(state.place).not.toHaveBeenCalled();
});
