import { SIMPLE_GUARD_BPS } from "@/config/trading";
import { ORDER_READINESS } from "@/copy/orderReadiness";
import { TERMS } from "@/copy/terms";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { VenueError } from "@/venue/errors";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { DEVICE_TRADE as D } from "@/copy/deviceTrade";
import { WAITING_TRADES as W } from "@/copy/waitingTrades";
import { STOP_TRADE as C } from "@/copy/stopTrade";
import type { LocalDeviceProblem } from "@/lib/trade/deviceProblem";
import { TRADE, WALLET } from "@/lib/routes/wallet";

import { SimpleTrade } from "./SimpleTrade";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { useState } from "react";
import type { SimpleDraft } from "@/lib/trade/draft";
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet-a", tradeAddress: "key-a" } }) }));
import { RESULT_BALANCES as B } from "@/copy/resultBalances";
import { ResultBalanceError } from "@/lib/trade/resultBalances";
vi.mock("@orderbook/core/hooks/useResultBalances", () => ({ useResultBalances: () => ({
  sameOwner: true, refresh: vi.fn(), query: { isPending: state.checkingResult, isError: !state.checkingResult, error: new ResultBalanceError("failed") },
}) }));
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: state.entryReady ? "open" : "paused", ready: state.entryReady, checking: false, canSubmit: () => state.entryReady, refresh: vi.fn(),
}) }));
vi.mock("@orderbook/core/hooks/venueQueries", () => ({ useTrader: () => ({ mainAddress: "wallet-a", tradeAddress: "key-a", pair: () => undefined }) }));
vi.mock("@orderbook/core/hooks/useCancelRecovery", () => ({ useCancelRecovery: () => ({ attempts: [], loading: false, failed: false, action: null }) }));

/*
 * The Simple buy and sell, as a first-time buyer goes through it (docs/UX.md 2.2):
 * type an amount, read "You get about", press Buy, read three lines, confirm,
 * read what happened. Only the hooks are faked; the maths, the words and the
 * screen are the real ones.
 */
const MARKET = {
  id: "native-local:7",
  name: "PDEX/USDT",
  baseAsset: { id: "native", ticker: "PDEX", name: "PDEX", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "USDT", name: "USDT", decimal: 6 },
  price_tick_size: 0.0001,
  qty_step_size: 0.1,
  minVolume: 5,
  minNotionalText: "5",
  takerFeeBps: 20,
  last: "0.8",
  price_change_percent_num: 2.4,
} as never;

const state = vi.hoisted(() => ({
  checkingResult: false,
  connected: true,
  bookReady: true,
  bookFailed: false,
  emptyBook: false,
  retryBook: vi.fn(),
  balances: [] as unknown[],
  mutateAsync: vi.fn(),
  issue: null as LocalDeviceProblem | null,
  balanceError: null as unknown,
  balanceState: "ready",
  refresh: vi.fn(),
  chartFails: false,
  waitingFails: false,
  entryReady: true,
  busy: vi.fn(),
}));
vi.mock("@orderbook/core/hooks/useWaitingTrades", () => ({ useWaitingTrades: () => {
  if (state.waitingFails) throw new Error("Waiting list failed");
  return { identity: "test-wallet-market", state: "ready", refresh: vi.fn(), query: { isFetching: false, data: {
    seq: 30, checkedAt: Date.now(), complete: true, rows: [{ id: 17, side: "buy", price: "0.8", remaining: "2", held: "1.6" }],
  } } };
} }));

vi.mock("./RecentPrices", () => ({ RecentPrices: ({ marketId, base, quote }: { marketId: string; base: string; quote: string }) => {
  if (state.chartFails) throw new Error("Price panel failed");
  return <div data-testid="price-panel">{marketId} {base}/{quote}</div>;
} }));

vi.mock("@orderbook/core/hooks", () => ({
  useFunds: () => ({ balances: state.balances, tradingBalanceState: state.balanceError ? "failed" : state.balanceState,
    tradingBalanceError: state.balanceError, refreshTradingBalance: state.refresh }),
  useSimpleBook: () => {
    const readCurrent = () => !state.bookReady || state.bookFailed ? null : state.emptyBook
      ? { asks: [], bids: [] } : { asks: [["0.8000", "1000"]], bids: [["0.7900", "1000"]] };
    return { levels: readCurrent(), readCurrent, failed: state.bookFailed, retry: state.retryBook };
  },
  useSimpleOrder: () => ({ mutateAsync: state.mutateAsync, isPending: false }),
}));
vi.mock("@/lib/account/useIsConnected", () => ({ useIsConnected: () => state.connected }));
vi.mock("@/lib/account/useSigningGate", () => ({
  useSigningGate: () => ({ issue: state.issue, run: (fn: () => Promise<void>) => fn(), blocked: null, unlockFor: null, pair: undefined, onDismiss: vi.fn(), onUnlocked: vi.fn() }),
}));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));

const usdt = (free: number) => [{ asset: { id: "local:7" }, free, reserved: 0 }, { asset: { id: "native" }, free: 50, reserved: 0 }];

function Subject({ market = MARKET }: { market?: typeof MARKET }) {
  const [draft, setDraft] = useState<SimpleDraft>({ side: "buy", typed: "" });
  return <SimpleTrade market={market} onAdvanced={vi.fn()} draft={draft} setDraft={setDraft} onBusyChange={state.busy} />;
}
const open = () =>
  render(
    <MemoryRouter>
      <Subject />
    </MemoryRouter>
  );

beforeEach(() => {
  state.connected = true;
  state.bookReady = true;
  state.bookFailed = false;
  state.emptyBook = false;
  state.retryBook.mockReset();
  state.balanceState = "ready";
  state.balances = usdt(120);
  state.mutateAsync = vi.fn();
  state.issue = null; state.balanceError = null; state.refresh = vi.fn();
  state.chartFails = false;
  state.waitingFails = false;
  state.entryReady = true; state.busy.mockReset();
});

it.each(["buy", "sell"])("gives the %s price guard a full touch target without placing an order", async side => {
  const user = userEvent.setup();
  open();
  if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
  const summary = screen.getByText(T.guardLine(String(SIMPLE_GUARD_BPS / 100)), { selector: "summary" });
  expect(summary).toHaveClass("min-h-[44px]");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  await user.click(summary);
  expect(screen.getByText(T.guardMore)).toBeVisible();
  await user.click(summary);
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

it.each(["buy", "sell"])("keeps a valid %s draft while waiting for prices and requires a fresh review", async side => {
  const user = userEvent.setup();
  state.bookReady = false;
  const panel = open();
  if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
  const field = screen.getByRole("textbox");
  await user.type(field, "abc");
  expect(screen.getByText(T.typeANumber)).toHaveAttribute("role", "alert");
  expect(field).toHaveAttribute("aria-invalid", "true");
  await user.clear(field);
  await user.type(field, "30");
  const pending = screen.getByText(T.gettingPrices);
  expect(pending).toBeVisible();
  expect.soft(pending).toHaveAttribute("role", "status");
  expect.soft(pending).not.toHaveClass("text-failure");
  expect.soft(field).toHaveAttribute("aria-invalid", "false");
  expect(field).toHaveAccessibleDescription(expect.stringContaining(T.gettingPrices));
  const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
  const review = screen.getByRole("button", { name: label });
  expect(review).toHaveAttribute("aria-disabled", "true");
  await user.click(review);
  expect(field).toHaveFocus();
  expect(field).toHaveValue("30");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(state.mutateAsync).not.toHaveBeenCalled();

  state.bookReady = true;
  panel.rerender(<MemoryRouter><Subject /></MemoryRouter>);
  expect(field).toHaveFocus();
  expect(field).toHaveValue("30");
  expect(field).toHaveAttribute("aria-invalid", "false");
  expect(field).not.toHaveAccessibleDescription(expect.stringContaining(T.gettingPrices));
  expect(screen.queryByText(T.gettingPrices)).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(review).toHaveAttribute("aria-disabled", "false");
  await user.click(review);
  expect(within(screen.getByRole("dialog")).getByRole("button", { name: label })).toBeVisible();
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

it.each([["buy", "1"], ["sell", "1"], ["sell", "0.01"]])("distinguishes the %s minimum for %s from invalid input", async (side, amount) => {
  const user = userEvent.setup();
  open();
  if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
  const field = screen.getByRole("textbox");
  await user.type(field, amount);
  const warning = screen.getByRole("alert");
  expect(warning).toBeVisible();
  expect(field).toHaveAccessibleDescription(expect.stringContaining(warning.textContent!));
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect.soft(warning).toHaveClass("border-l-2", "border-attention/45", "text-text");
  expect.soft(warning).not.toHaveClass("border-attention");
  expect.soft(warning).not.toHaveClass("text-failure");
  await user.clear(field);
  await user.type(field, "abc");
  const invalid = screen.getByText(T.typeANumber);
  expect(invalid).toHaveClass("text-failure");
  expect(invalid).not.toHaveClass("border-attention");
  expect(invalid).not.toHaveClass("border-attention/45");
  await user.clear(field);
  await user.type(field, "30");
  expect(field).toHaveAttribute("aria-invalid", "false");
  expect(screen.queryByText(T.typeANumber)).toBeNull();
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

describe("Simple tab accessibility", () => {
  it("names the choice and links both tabs to the amount panel labelled by the selected tab", async () => {
    const user = userEvent.setup();
    open();
    const list = screen.getByRole("tablist", { name: /buy or sell/i });
    const buy = within(list).getByRole("tab", { name: T.buy });
    const sell = within(list).getByRole("tab", { name: T.sell });
    const panel = screen.getByRole("tabpanel", { name: T.buy });
    expect(panel.id).toBeTruthy();
    expect(buy.id).toBeTruthy();
    expect(sell.id).toBeTruthy();
    expect(buy.id).not.toBe(sell.id);
    for (const tab of [buy, sell]) expect(tab).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", buy.id);
    expect(within(panel).getByRole("textbox")).toHaveAccessibleName(/you pay/i);
    buy.focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tabpanel", { name: T.sell })).toBe(panel);
    expect(panel).toHaveAttribute("aria-labelledby", sell.id);
    expect(within(panel).getByRole("textbox")).toHaveAccessibleName(/you sell/i);
    await user.click(buy);
    expect(panel).toHaveAccessibleName(T.buy);
  });

  it("keeps panel and tab IDs unique across mounted forms", () => {
    open();
    open();
    const panels = screen.getAllByRole("tabpanel");
    const tabs = screen.getAllByRole("tab");
    expect(panels).toHaveLength(2);
    expect(new Set([...panels, ...tabs].map(node => node.id)).size).toBe(6);
    for (const panel of panels) {
      expect(tabs.filter(tab => tab.getAttribute("aria-controls") === panel.id)).toHaveLength(2);
    }
  });
});

describe("Simple keyboard navigation", () => {
  it("moves focus and selection together without submitting an order", async () => {
    const user = userEvent.setup();
    open();
    const buy = screen.getByRole("tab", { name: T.buy });
    const sell = screen.getByRole("tab", { name: T.sell });
    buy.focus();
    for (const [key, selected, other] of [
      ["ArrowRight", sell, buy], ["ArrowRight", buy, sell],
      ["ArrowLeft", sell, buy], ["ArrowLeft", buy, sell],
      ["End", sell, buy], ["End", sell, buy],
      ["Home", buy, sell], ["Home", buy, sell],
    ] as const) {
      await user.keyboard(`{${key}}`);
      expect(selected).toHaveFocus();
      expect(selected).toHaveAttribute("aria-selected", "true");
      expect(selected.tabIndex).toBe(0);
      expect(other).toHaveAttribute("aria-selected", "false");
      expect(other.tabIndex).toBe(-1);
    }
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });

  it("prevents scrolling only for plain navigation keys", () => {
    open();
    const buy = screen.getByRole("tab", { name: T.buy });
    buy.focus();
    for (const modifier of ["altKey", "metaKey", "ctrlKey", "shiftKey"]) {
      expect(fireEvent.keyDown(buy, { key: "ArrowLeft", [modifier]: true })).toBe(true);
    }
    expect(fireEvent.keyDown(buy, { key: "ArrowDown" })).toBe(true);
    expect(buy).toHaveFocus();
    expect(buy).toHaveAttribute("aria-selected", "true");
    expect(fireEvent.keyDown(buy, { key: "End" })).toBe(false);
  });

  it("tabs directly to the amount and returns to the selected side", async () => {
    const user = userEvent.setup();
    open();
    const buy = screen.getByRole("tab", { name: T.buy });
    const sell = screen.getByRole("tab", { name: T.sell });
    buy.focus();
    await user.tab();
    expect(screen.getByRole("textbox")).toHaveFocus();
    await user.tab({ shift: true });
    expect(buy).toHaveFocus();
    await user.click(sell);
    await user.tab();
    expect(screen.getByRole("textbox")).toHaveFocus();
    await user.tab({ shift: true });
    expect(sell).toHaveFocus();
    expect(buy.tabIndex).toBe(-1);
  });
});

describe("buying with the Simple view", () => {
  it("keeps its draft during stop review, including when new orders are paused", async () => {
    state.entryReady = false; open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: W.show }));
    await userEvent.click(within(screen.getByRole("group", { name: W.trade("17") })).getByRole("button", { name: C.stop }));
    expect(screen.getByRole("dialog", { name: C.title })).toBeVisible();
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: T.advanced })).toBeDisabled();
    expect(state.busy).toHaveBeenLastCalledWith(true);
    await userEvent.click(screen.getByRole("button", { name: C.back }));
    expect(screen.getByRole("textbox")).toBeEnabled();
    expect(screen.getByRole("textbox")).toHaveValue("30");
    expect(state.busy).toHaveBeenLastCalledWith(false);
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it("shows waiting trades without losing the draft and pauses their reader during review", async () => {
    open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: W.show }));
    expect(screen.getByRole("group", { name: W.trade("17") })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: W.trade("17") })).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.back }));
    expect(screen.getByRole("textbox")).toHaveValue("30");
    expect(screen.getByRole("group", { name: W.trade("17") })).toBeInTheDocument();
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it("contains waiting-list render errors without taking away the trade controls", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      state.waitingFails = true; open();
      await userEvent.click(screen.getByRole("button", { name: W.show }));
      expect(screen.getByRole("alert")).toHaveTextContent("Waiting trades could not load.");
      await userEvent.type(screen.getByRole("textbox"), "30");
      await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    } finally { log.mockRestore(); }
  });
  it("shows the selected pair's price panel", () => {
    open(); expect(screen.getByTestId("price-panel")).toHaveTextContent("PDEX/USDT");
  });
  it("keeps the trade draft and controls usable when the price panel crashes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      state.chartFails = true; open();
      expect(screen.getByRole("alert")).toHaveTextContent("Recent prices could not load.");
      await userEvent.type(screen.getByRole("textbox"), "30");
      await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(state.mutateAsync).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });
  it("keeps the known trade result and Done when its balance read fails", async () => {
    state.mutateAsync.mockResolvedValue({ orderId: 9, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base", outcome: "all",
      balanceTarget: { mainAddress: "wallet", tradeAddress: "key", marketId: "native-local:7", orderId: 9 } });
    open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    expect(await screen.findByText("You bought 37.0258 PDEX for 29.68 USDT.")).toBeInTheDocument();
    expect(screen.getByText(/We could not read your funds/)).toBeInTheDocument();
    const result = within(screen.getByRole("dialog"));
    expect.soft(result.getByText("✓")).toHaveClass("bg-success/12", "text-success");
    expect(result.getByText("✓")).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(state.mutateAsync).toHaveBeenCalledTimes(1);
  });
  it("uses the readable action label on the selected side as keyboard selection changes", async () => {
    open();
    const buy = screen.getByRole("tab", { name: T.buy });
    const sell = screen.getByRole("tab", { name: T.sell });
    expect(buy).toHaveClass("bg-up", "text-on-action");
    expect(sell).toHaveClass("text-muted");
    buy.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(sell).toHaveFocus();
    expect(sell).toHaveClass("bg-down", "text-on-action");
    expect(buy).toHaveClass("text-muted");
  });

  it.each(["buy", "sell"] as const)("keeps a lost %s response uncertain and sends the user to history", async (side) => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "network", reason: "ProxyExpired", message: "lost response" }));
    open();
    if (side === "sell") await userEvent.click(screen.getByRole("tab", { name: T.sell }));
    await userEvent.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    expect(screen.getByRole("button", { name: label })).toHaveClass(side === "buy" ? "bg-up" : "bg-down");
    await userEvent.click(screen.getByRole("button", { name: label }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    expect(await screen.findByText(T.unknownResult)).toBeInTheDocument();
    const result = within(screen.getByText(T.unknownResult).closest('[role="status"]') as HTMLElement);
    expect.soft(result.getByText("!")).toHaveClass("bg-attention/12", "text-text");
    expect(result.getByText("!")).toHaveAttribute("aria-hidden", "true");
    expect.soft(result.getByRole("link", { name: T.viewHistory })).toHaveClass("text-text", "underline");
    expect(screen.queryByText(side === "buy" ? T.failedBuy : T.failedSell)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.tryAgain })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: D.manage })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: T.viewHistory })).toHaveAttribute("href", `${WALLET.activity}?tab=orders&check=trade`);
    expect(screen.getByRole("link", { name: T.viewHistory })).toHaveClass("min-h-[44px]", "min-w-[44px]");
    expect(state.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["buy", "InsufficientFunds", TERMS.funds, WALLET.root],
    ["sell", "InsufficientFunds", TERMS.funds, WALLET.root],
    ["buy", "MarketDisabled", TERMS.markets, TRADE.markets],
    ["sell", "UnknownMarket", TERMS.markets, TRADE.markets],
  ] as const)("points a refused %s to the right place for %s without resending", async (side, reason, destination, href) => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "rejected", reason, status: 202, message: "internal detail" }));
    open();
    if (side === "sell") await userEvent.click(screen.getByRole("tab", { name: T.sell }));
    await userEvent.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    await userEvent.click(screen.getByRole("button", { name: label }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    const result = within((await screen.findByText(side === "buy" ? T.failedBuy : T.failedSell)).closest('[role="status"]') as HTMLElement);
    expect.soft(result.getByText("×")).toHaveClass("bg-failure/12", "text-failure");
    expect(result.getByText("×")).toHaveAttribute("aria-hidden", "true");
    expect.soft(result.getByRole("link", { name: new RegExp(destination) })).toHaveClass("text-text", "underline");
    expect(result.getByRole("link", { name: new RegExp(destination) })).toHaveAttribute("href", href);
    expect(result.getByRole("link", { name: new RegExp(destination) })).toHaveClass("min-h-[44px]", "min-w-[44px]");
    expect(result.queryByText(/still updating|internal detail/i)).toBeNull();
    if (reason === "InsufficientFunds") {
      await userEvent.click(result.getByRole("button", { name: T.tryAgain }));
      expect(screen.getByRole("textbox")).toHaveValue("30");
    }
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it.each(["buy", "sell"])("lets the user check the %s draft after an unfamiliar refusal", async (side) => {
    state.mutateAsync.mockRejectedValue(new VenueError({
      kind: "rejected", reason: "FutureReason", status: 202, message: "internal detail",
    }));
    open();
    if (side === "sell") await userEvent.click(screen.getByRole("tab", { name: T.sell }));
    await userEvent.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    await userEvent.click(screen.getByRole("button", { name: label }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    const headline = await screen.findByText(side === "buy" ? T.failedBuy : T.failedSell);
    const result = within(headline.closest('[role="status"]') as HTMLElement);
    expect(result.getByText(/check (your|the) order details/i)).toBeVisible();
    expect(result.queryByText(/internal detail|FutureReason/i)).toBeNull();
    await userEvent.click(result.getByRole("button", { name: T.tryAgain }));
    expect(screen.getByRole("textbox")).toHaveValue("30");
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it.each(["buy", "sell"])("keeps the %s outcome readable before the final dismissal and returns focus on Escape", async side => {
    const user = userEvent.setup();
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "network", message: "lost reply" }));
    open();
    if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
    await user.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    const opener = screen.getByRole("button", { name: label });
    await user.click(opener);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    const outcome = await screen.findByText(T.unknownResult);
    const history = screen.getByRole("link", { name: T.viewHistory });
    const done = screen.getByRole("button", { name: T.done });
    expect(done).toHaveFocus();
    expect(outcome.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect.soft(history.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.tab();
    expect(history).toHaveFocus();
    await user.tab();
    expect(done).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it.each(["buy", "sell"])("returns keyboard focus to the editable %s amount after a refusal", async (side) => {
    const user = userEvent.setup();
    state.mutateAsync.mockRejectedValue(new VenueError({
      kind: "rejected", reason: "InsufficientFunds", status: 202, message: "refused",
    }));
    open();
    if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
    await user.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    const opener = screen.getByRole("button", { name: label });
    opener.focus();
    await user.keyboard("{Enter}");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    const edit = await screen.findByRole("button", { name: T.tryAgain });
    expect(screen.getByRole("button", { name: T.done })).toHaveFocus();
    await user.tab({ shift: true });
    expect(edit).toHaveFocus();
    expect(edit).toHaveClass("min-h-[44px]", "min-w-[44px]");
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).toBeNull();
    const amount = screen.getByRole("textbox");
    expect(amount).toHaveValue("30");
    expect(amount).toHaveFocus();
    await user.keyboard("{Control>}a{/Control}20");
    expect(amount).toHaveValue("20");
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it("keeps the editable amount description with its own form", async () => {
    const user = userEvent.setup();
    open();
    open();
    const [first, second] = screen.getAllByRole("textbox");
    await user.type(second, "9999");
    expect(second).toHaveAccessibleDescription(/spend up to/i);
    expect(first).not.toHaveAccessibleDescription(/spend up to/i);
  });

  it.each(["buy", "sell"])("requires a fresh press to confirm the %s review", async side => {
    const user = userEvent.setup();
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "network", message: "lost reply" }));
    open();
    if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
    await user.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    const title = side === "buy" ? T.reviewBuy("PDEX") : T.reviewSell("PDEX");
    const opener = screen.getByRole("button", { name: label });
    opener.focus();
    await user.keyboard("{Enter}");
    const sheet = screen.getByRole("dialog", { name: title });
    const confirm = within(sheet).getByRole("button", { name: label });
    expect(confirm).toHaveFocus();
    for (const key of ["Enter", " "]) {
      expect.soft(fireEvent.keyDown(confirm, { key, repeat: true })).toBe(false);
      fireEvent.keyUp(confirm, { key });
    }
    expect(state.mutateAsync).not.toHaveBeenCalled();
    expect(confirm).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText(T.unknownResult)).toBeVisible();
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it.each(["buy", "sell"])("ignores a second click reaching either %s review action", async side => {
    const user = userEvent.setup();
    open();
    if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
    await user.type(screen.getByRole("textbox"), "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    await user.click(screen.getByRole("button", { name: label }));
    const dialog = screen.getByRole("dialog");
    const back = within(dialog).getByRole("button", { name: T.back });
    const confirm = within(dialog).getByRole("button", { name: label });
    fireEvent.click(back, { detail: 2 });
    expect(dialog).toBeVisible();
    fireEvent.click(confirm, { detail: 2 });
    expect(state.mutateAsync).not.toHaveBeenCalled();
    expect(confirm).toHaveFocus();
    await user.click(back);
    expect(dialog).not.toBeInTheDocument();
  });

  it.each(["buy", "sell"])("keeps %s review Back reachable by touch and keyboard", async side => {
    const user = userEvent.setup();
    open();
    if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
    const amount = screen.getByRole("textbox");
    await user.type(amount, "30");
    const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
    const opener = screen.getByRole("button", { name: label });
    await user.click(opener);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: label })).toHaveFocus();
    await user.tab({ shift: true });
    const check = dialog.getByRole("button", { name: ORDER_READINESS.retry });
    expect(check).toHaveFocus();
    expect(check).toHaveClass("min-h-[44px]", "min-w-[44px]");
    await user.tab();
    await user.tab();
    const back = dialog.getByRole("button", { name: T.back });
    expect(back).toHaveFocus();
    expect(back).toHaveClass("min-h-[44px]", "min-w-[44px]");
    await user.keyboard("{Enter}");
    expect(opener).toHaveFocus();
    expect(amount).toHaveValue("30");
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });

  it("returns keyboard focus to the opener on review Back without sending", async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByRole("textbox"), "30");
    const opener = screen.getByRole("button", { name: T.buyButton("PDEX") });
    await user.click(opener);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.back }));
    expect(opener).toHaveFocus();
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });

  it("keeps a lost response unknown even when it carries a balance refusal name", async () => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "network", reason: "InsufficientFunds", message: "lost response" }));
    open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    const label = T.buyButton("PDEX");
    await userEvent.click(screen.getByRole("button", { name: label }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    const result = within((await screen.findByText(T.unknownResult)).closest('[role="status"]') as HTMLElement);
    expect(result.getByRole("link", { name: T.viewHistory })).toHaveAttribute("href", WALLET.activity + "?tab=orders&check=trade");
    expect(result.queryByRole("link", { name: new RegExp(TERMS.funds) })).toBeNull();
    expect(result.queryByRole("button", { name: T.tryAgain })).toBeNull();
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });

  it("maps a named refusal after the service adapter, regardless of its sentence", async () => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "rejected", reason: "ProxyExpired", status: 202, message: "new words" }));
    open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    expect(await screen.findByText(D.reason.expired)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: D.manage })).toHaveAttribute("href", WALLET.accounts);
    expect(screen.queryByRole("button", { name: T.tryAgain })).not.toBeInTheDocument();
  });
  it("explains a missing local key before a trade and recovers without replacing the draft", async () => {
    state.issue = "missingKey"; const view = open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    expect(screen.getByText(D.reason.missingKey)).toBeInTheDocument();
    expect(screen.getByText(D.origin)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: D.manage })).toHaveAttribute("href", WALLET.accounts);
    expect(screen.getByRole("button", { name: T.buyButton("PDEX") })).toBeDisabled();
    state.issue = null; view.rerender(<MemoryRouter><Subject /></MemoryRouter>);
    expect(screen.queryByText(D.reason.missingKey)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    expect(screen.getByRole("dialog")).toBeInTheDocument(); expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it("names an expired balance-read session before the user tries a trade", () => {
    state.balanceError = new VenueError({ kind: "scope_expired", message: "old words" }); open();
    expect(screen.getByText(D.reason.expired)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: D.manage })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: D.checkFunds })).not.toBeInTheDocument();
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it("shows a new device block inside the review where the user can act on it", async () => {
    const view = open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    state.issue = "missingKey"; view.rerender(<MemoryRouter><Subject /></MemoryRouter>);
    const review = within(screen.getByRole("dialog"));
    expect(review.getByText(D.reason.missingKey)).toBeInTheDocument();
    expect(review.getByRole("link", { name: D.manage })).toBeInTheDocument();
    expect.soft(review.getByRole("link", { name: D.manage })).toHaveClass("text-text", "underline");
    expect(review.getByRole("button", { name: T.buyButton("PDEX") })).toBeDisabled();
    expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it("offers an explicit funds check for a locked balance read without placing a trade", async () => {
    state.balanceError = new VenueError({ kind: "locked", message: "locked" }); open();
    expect(screen.getByText(D.reason.locked)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: D.checkFunds }));
    expect(state.refresh).toHaveBeenCalledOnce(); expect(state.mutateAsync).not.toHaveBeenCalled();
  });
  it.each(["OutOfScopeMarket", "OrderNotionalExceeded", "DailyNotionalExceeded"])("explains %s with its own next step", async reason => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "rejected", reason, message: "new words" }));
    open(); await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    const issue = reason === "OutOfScopeMarket" ? "pair" : reason === "OrderNotionalExceeded" ? "perTrade" : "window";
    expect(await screen.findByText(D.reason[issue])).toBeInTheDocument();
    for (const link of within(screen.getByRole("dialog")).getAllByRole("link")) {
      expect(link).toHaveClass("min-h-[44px]", "min-w-[44px]");
    }
    expect(screen.getByRole("link", { name: D.manage })).toBeInTheDocument();
    if (issue === "pair") expect(screen.getByRole("link", { name: D.markets })).toHaveAttribute("href", "/markets");
    else expect(screen.getByRole("button", { name: T.tryAgain })).toBeInTheDocument();
    if (issue === "window") expect(screen.getByText(D.window)).toBeInTheDocument();
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  });
  it("says after a part that traded that it is confirmed a little later, without naming a time", async () => {
    state.mutateAsync.mockResolvedValue({ orderId: 9, base: "10", quote: "8", fee: "0.02", feeIn: "base", outcome: "part" }); open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    expect(await screen.findByText(T.confirmedLater)).toBeVisible();
    expect(T.confirmedLater).not.toMatch(/\d|minute|hour|second|soon|moment/i);
  });
  it("does not speak of a new trade when the order was refused", async () => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "rejected", reason: "MarketDisabled", message: "x" })); open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    expect(await screen.findByText(T.failedBuy)).toBeInTheDocument();
    expect(screen.queryByText(T.confirmedLater)).not.toBeInTheDocument();
  });
  it.each([
    ["traded nothing", { orderId: 9, base: "0", quote: "0", fee: "0", feeIn: "base", outcome: "none" }, T.noneBought("USDT")],
    ["cannot be read", { orderId: 9, base: "0", quote: "0", fee: "0", feeIn: "base", outcome: "unknown" }, T.unknownResult],
  ])("does not speak of a new trade when the order %s", async (_name, result, headline) => {
    state.mutateAsync.mockResolvedValue(result); open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: T.buyButton("PDEX") }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: T.buyButton("PDEX") }));
    expect(await screen.findByText(headline)).toBeInTheDocument();
    expect(screen.queryByText(T.confirmedLater)).not.toBeInTheDocument();
  });
  it("shows what you get as you type, after the fee, and a button that names the coin", async () => {
    open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    // 30 / 0.808 = 37.1 PDEX, less 0.2%.
    expect(screen.getByText("about 37.0258 PDEX")).toBeInTheDocument();
    expect(screen.getByText("Fee: about 0.0742 PDEX. It comes out of what you get.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy PDEX" })).toBeEnabled();
  });

  it("reviews in three lines, sends a capped order that fills now or cancels the rest, and says what happened", async () => {
    state.mutateAsync.mockResolvedValue({ orderId: 9, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base", outcome: "all" });
    open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));

    const review = screen.getByRole("dialog", { name: "Buy PDEX?" });
    expect(within(review).getByText("about 29.68 USDT")).toBeInTheDocument();
    expect(within(review).getByText("about 37.0258 PDEX")).toBeInTheDocument();
    expect(within(review).getByText(/Never more than 29.98 USDT\./)).toBeInTheDocument();

    await userEvent.click(within(review).getByRole("button", { name: "Buy PDEX" }));
    expect(state.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ side: "Bid", type: "LIMIT", price: "0.808", amount: "37.1", tif: "ioc" })
    );
    // What the buyer ends up with: 37.1 less the 0.0742 fee.
    expect(await screen.findByText("You bought 37.0258 PDEX for 29.68 USDT.")).toBeInTheDocument();
    expect(screen.getByText(T.confirmedLater)).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("says plainly when it did not work, and keeps the amount to try again", async () => {
    state.mutateAsync.mockRejectedValue(new VenueError({ kind: "order_entry_closed", message: "order entry is closed" }));
    open();
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Buy PDEX" }));
    expect(await screen.findByText("That did not work. Nothing was bought.")).toBeInTheDocument();
    // In the copy deck's words, never the gateway's sentence.
    expect(screen.getByText("New orders are paused for now. Your trade was not placed. Try again later.")).toBeInTheDocument();
    expect(screen.queryByText("order entry is closed")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("textbox")).toHaveValue("30");
  });

  it("names the available funds and offers Add funds for the shortfall", async () => {
    open();
    await userEvent.type(screen.getByRole("textbox"), "500");
    expect(screen.getByRole("alert")).toHaveTextContent("You can spend up to 120 USDT.");
    expect(screen.getByRole("button", { name: T.addFunds })).toBeEnabled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("asks for a number when the button is pressed with nothing typed", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Type a number, like 25 or 0.5.");
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("says how it read an amount written with a comma", async () => {
    open();
    await userEvent.type(screen.getByRole("textbox"), "0,500");
    expect(screen.getByText("We read this as 0.5.")).toBeInTheDocument();
  });

  it("fills the amount from a chip", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "50%" }));
    expect(screen.getByRole("textbox")).toHaveValue("60");
    await userEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(screen.getByRole("textbox")).toHaveValue("120");
  });

  it("reads an amount written the way people write it", async () => {
    state.balances = usdt(5000);
    open();
    await userEvent.type(screen.getByRole("textbox"), "1,000");
    // Read as one thousand: more than the 1,000 PDEX on offer inside the guard, so it offers 800 USDT worth.
    expect(screen.getByText("Right now you can buy about 800 USDT worth at a fair price.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy 800 USDT worth" })).toBeEnabled();
  });

  it("asks a visitor to connect, and someone with nothing to add funds", async () => {
    state.connected = false;
    const { unmount } = open();
    expect(screen.getByRole("button", { name: TERMS.connectWallet })).toBeInTheDocument();
    unmount();
    state.connected = true;
    state.balances = usdt(0);
    open();
    expect(screen.getByRole("button", { name: "Add funds" })).toBeInTheDocument();
  });

  it("sells in the coin, with the fee in the coin received", async () => {
    open();
    await userEvent.click(screen.getByRole("tab", { name: "Sell" }));
    await userEvent.type(screen.getByRole("textbox"), "10");
    // 10 x 0.79 = 7.9 USDT, less 0.2% = 7.8842, shown like money and never overstated.
    expect(screen.getByText("about 7.88 USDT")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sell PDEX" })).toBeEnabled();
  });
});

describe("the Simple view's 24-hour change (issue #52)", () => {
  it("omits a malformed last price and its unit in Simple", () => {
    const bad = { ...(MARKET as object), last: "73oops" } as never;
    render(<MemoryRouter><Subject market={bad} /></MemoryRouter>);
    expect(screen.queryByText("73")).toBeNull();
    expect(screen.queryByText(UNKNOWN_FIGURE)).toBeNull();
  });

  it("keeps a small last price visible in Simple", () => {
    const tiny = { ...(MARKET as object), last: "0.000000000001" } as never;
    render(<MemoryRouter><Subject market={tiny} /></MemoryRouter>);
    expect(screen.getByText("0.000000000001")).toBeVisible();
  });

  it("shows the change next to the price when it is known", () => {
    open();
    expect(screen.getByText("+2.40%")).toBeInTheDocument();
  });

  it("shows nothing, not a hyphen, next to the price when the change is not known", () => {
    const unknown = { ...(MARKET as object), price_change_percent_num: Number.NaN } as never;
    render(<MemoryRouter><Subject market={unknown} /></MemoryRouter>);
    expect(screen.getByText("0.8")).toBeInTheDocument();
    expect(screen.queryByText(UNKNOWN_FIGURE)).toBeNull();
    expect(screen.queryByText(/^[+-]?\d+\.\d\d%$/)).toBeNull();
  });
});


it.each(["stale", "loading", "failed"])("does not size Simple orders from a %s cached balance", async status => {
  state.balanceState = status;
  open();
  expect(screen.getByText(status === "stale" ? "Your exchange balance is out of date." : T.balanceUnknown)).toBeVisible();
  for (const label of ["25%", "50%", "75%", "Max"]) expect(screen.getByRole("button", { name: label })).toBeDisabled();
  expect(screen.getByRole("textbox")).toHaveValue("");
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

it.each(["buy", "sell"])("separates failed %s prices from empty liquidity and retries without losing the draft", async side => {
  const user = userEvent.setup();
  const panel = open();
  const redraw = () => panel.rerender(<MemoryRouter><Subject /></MemoryRouter>);
  if (side === "sell") await user.click(screen.getByRole("tab", { name: T.sell }));
  const field = screen.getByRole("textbox");
  await user.type(field, "30");
  const label = side === "buy" ? T.buyButton("PDEX") : T.sellButton("PDEX");
  const review = screen.getByRole("button", { name: label });
  expect(review).toHaveAttribute("aria-disabled", "false");
  state.bookFailed = true;
  redraw();
  expect(field).toHaveFocus();
  expect.soft(field).toHaveAccessibleDescription(expect.stringContaining(T.pricesUnavailable));
  expect(field).toHaveAttribute("aria-invalid", "false");
  expect.soft(review).toHaveAttribute("aria-disabled", "true");
  expect.soft(screen.queryByText(/^about /i)).toBeNull();
  const retry = screen.getByRole("button", { name: T.retryPrices });
  expect(screen.getByText(T.pricesUnavailable)).toHaveAttribute("role", "alert");
  await user.click(review);
  expect(screen.queryByRole("dialog")).toBeNull();
  retry.focus();
  await user.keyboard("{Enter}");
  expect(state.retryBook).toHaveBeenCalledOnce();
  expect(field).toHaveFocus();
  state.bookFailed = false;
  state.bookReady = false;
  redraw();
  expect(screen.getByText(T.gettingPrices)).toHaveAttribute("role", "status");
  state.bookReady = true;
  state.emptyBook = true;
  redraw();
  const empty = side === "buy" ? T.nobodySelling("PDEX") : T.nobodyBuying("PDEX");
  expect(screen.getByText(empty)).toHaveAttribute("role", "alert");
  expect(review).toHaveAttribute("aria-disabled", "true");
  state.emptyBook = false;
  redraw();
  expect(review).toHaveAttribute("aria-disabled", "false");
  expect(field).toHaveValue("30");
  expect(field).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

it.each([true, false])("restores focus only if the disappearing price retry held it (%s)", async focused => {
  state.bookFailed = true;
  const panel = open();
  const field = screen.getByRole("textbox");
  await userEvent.type(field, "30");
  const retry = screen.getByRole("button", { name: T.retryPrices });
  const target = focused ? retry : screen.getByRole("tab", { name: T.sell });
  target.focus();
  expect(target).toHaveFocus();
  state.bookFailed = false;
  panel.rerender(<MemoryRouter><Subject /></MemoryRouter>);
  expect(retry).not.toBeInTheDocument();
  expect(focused ? field : target).toHaveFocus();
  expect(state.mutateAsync).not.toHaveBeenCalled();
});

it("tracks guidance through the balance read, scrolling and resize without replaying the trade", async () => {
  let notify = () => {};
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(update: () => void) { notify = update; }
    observe = observe;
    disconnect = disconnect;
  });
  try {
    state.checkingResult = true;
    state.mutateAsync.mockResolvedValue({ orderId: 9, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base", outcome: "all",
      balanceTarget: { mainAddress: "wallet", tradeAddress: "key", marketId: "native-local:7", orderId: 9 } });
    const app = open();
    const buy = T.buyButton("PDEX");
    await userEvent.type(screen.getByRole("textbox"), "30");
    const opener = screen.getByRole("button", { name: buy });
    await userEvent.click(opener);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: buy }));
    const balance = await screen.findByRole("region", { name: B.title });
    expect(balance).toHaveTextContent(B.loading);
    const result = balance.closest('[role="status"]')!;
    const done = within(screen.getByRole("dialog")).getByRole("button", { name: T.done });
    expect(done).toHaveFocus();
    let height = 450;
    let content = 450;
    Object.defineProperties(result, {
      clientHeight: { get: () => height }, scrollHeight: { get: () => content },
    });
    const more = () => result.querySelector("[data-result-more]");
    act(notify);
    expect(more()).toBeNull();
    state.checkingResult = false;
    app.rerender(<MemoryRouter><Subject /></MemoryRouter>);
    expect(balance).toHaveTextContent(B.failed);
    content = 620;
    act(notify);
    expect(more()).toBeVisible();
    expect(more()).toHaveAttribute("aria-hidden", "true");
    expect(result.querySelector("[aria-live]")).toBeNull();
    expect(observe).toHaveBeenCalledWith(result);
    expect(observe).toHaveBeenCalledWith(balance);
    expect(done).toHaveFocus();
    fireEvent.scroll(result, { target: { scrollTop: 169.75 } });
    expect(more()).toBeNull();
    fireEvent.scroll(result, { target: { scrollTop: 70 } });
    expect(more()).toBeVisible();
    height = 550;
    act(notify);
    expect(more()).toBeNull();
    expect(result.scrollTop).toBe(70);
    content = 750;
    act(notify);
    expect(more()).toBeVisible();
    height = 750;
    fireEvent.scroll(result, { target: { scrollTop: -10 } });
    expect(more()).toBeNull();
    expect(result).toHaveTextContent(T.bought("37.0258", "PDEX", "29.68", "USDT"));
    await userEvent.click(done);
    expect(disconnect).toHaveBeenCalled();
    expect(opener).toHaveFocus();
    expect(state.mutateAsync).toHaveBeenCalledOnce();
  } finally {
    state.checkingResult = false;
    vi.unstubAllGlobals();
  }
});
