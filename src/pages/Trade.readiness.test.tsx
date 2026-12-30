import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Trade } from "./Trade";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { ORDER_READINESS_MAX_AGE_MS } from "@/lib/trade/orderReadiness";
import { VenueError } from "@/venue/errors";

const state = vi.hoisted(() => ({ check: vi.fn(), place: vi.fn(), simple: vi.fn(), unlock: vi.fn(), deferUnlock: false,
  pending: null as (() => Promise<void>) | null, status: "open" as "open" | "paused" | "stopped" | "halted" }));
const market = { id: "native-local:7", name: "PDEX/USDT", baseAsset: { id: "native", ticker: "PDEX", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "USDT", decimal: 6 }, price_tick_size: 0.0001, qty_step_size: 0.1,
  minVolume: 5, minNotionalText: "5", takerFeeBps: 20, last: "0.8" };
vi.mock("@orderbook/core/utils/orderbookService/venue/service", async (actual) => ({
  ...(await actual<Record<string, unknown>>()), venueService: () => ({ orderReadiness: state.check }),
}));
vi.mock("@orderbook/core/hooks", () => ({
  useMarkets: () => ({ list: [market], loading: false }),
  useFunds: () => ({ balances: [{ asset: market.quoteAsset, free: 120 }, { asset: market.baseAsset, free: 50 }] }),
  useSimpleBook: () => {
    const readCurrent = () => ({ asks: [["0.8", "1000"]], bids: [["0.79", "1000"]] });
    return { levels: readCurrent(), readCurrent };
  },
  useBookLevels: () => ({ asks: [["0.8", "1000"]], bids: [["0.79", "1000"]] }),
  useOrderbook: () => ({ asks: [[0.8, 1000]], bids: [[0.79, 1000]] }),
  useRecentTrades: () => ({ list: [] }), useOpenOrders: () => ({ openOrders: [], isLoading: false, isError: false }),
  useSimpleOrder: () => ({ mutateAsync: state.simple, isPending: false }),
  useCreateOrder: () => ({ mutateAsync: state.place, isPending: false }),
  useCancelAllOrders: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { mainAddress: "wallet", tradeAddress: "key" },
}) }));
vi.mock("@/lib/account/useIsConnected", () => ({ useIsConnected: () => true }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({
  run: async (action: () => Promise<void>) => { state.unlock(); if (state.deferUnlock) state.pending = action; else await action(); },
  blocked: null, unlockFor: null, pair: undefined, onDismiss: vi.fn(), onUnlocked: vi.fn(),
}) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
vi.mock("@/components/trading/PriceChart", () => ({ PriceChart: () => null }));
vi.mock("@/features/simpleTrade/RecentPrices", () => ({ RecentPrices: () => null }));
vi.mock("@/features/simpleTrade/WaitingTrades", () => ({ WaitingTrades: () => null }));
vi.mock("@/components/trading/OrderRecovery", () => ({ OrderRecovery: () => null }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
let client: QueryClient;
const open = async (mode = "simple") => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><MemoryRouter initialEntries={[`/trading/${market.id}`]}>
    <Routes><Route path="/trading/:id" element={<Trade />} /></Routes>
  </MemoryRouter></QueryClientProvider>;
  const view = render(ui());
  if (mode === "pro") await userEvent.click(screen.getByRole("button", { name: S.advanced }));
  return { ...view, redraw: () => view.rerender(ui()) };
};
const enter = async (mode: string) => {
  if (mode === "pro") {
    await userEvent.type(screen.getByRole("textbox", { name: /Price/ }), "0.8");
    await userEvent.type(screen.getByRole("textbox", { name: /Amount/ }), "30");
  } else await userEvent.type(screen.getByRole("textbox"), "30");
};
beforeEach(() => {
  vi.resetAllMocks(); state.status = "open"; state.deferUnlock = false; state.pending = null;
  state.check.mockImplementation(async () => ({ state: state.status, checkedAt: Date.now() }));
  state.simple.mockResolvedValue({ orderId: 9, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base", outcome: "all" });
});
afterEach(() => { client?.clear(); vi.restoreAllMocks(); });
describe("new-order readiness in the actual Simple and Advanced forms", () => {
  it("keeps the draft after a service preflight failure, without a resend", async () => {
    state.simple.mockRejectedValue(new VenueError({ kind: "invalid", reason: "order_preflight_unavailable", message: "changed" }));
    await open(); await screen.findByText(T.open); await enter("simple");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Buy PDEX" }));
    expect(await screen.findByText(T.notSent)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: S.tryAgain }));
    expect(screen.getByDisplayValue("30")).toBeInTheDocument(); expect(state.simple).toHaveBeenCalledTimes(1);
  });
  it.each(["simple", "pro"])("keeps the %s draft while paused, then waits for an explicit trade after reopening", async (mode) => {
    state.status = "paused"; await open(mode); expect(await screen.findByText(T.paused)).toBeInTheDocument();
    await enter(mode); const buy = screen.getByRole("button", { name: "Buy PDEX" });
    expect(buy).toBeDisabled(); await userEvent.click(buy);
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
    state.status = "open"; await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.open)).toBeInTheDocument(); expect(buy).toBeEnabled();
    expect(screen.getByDisplayValue("30")).toBeInTheDocument(); expect(state.place).not.toHaveBeenCalled();
    await userEvent.click(buy);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: mode === "simple" ? "Buy PDEX" : "Place order" }));
    expect(mode === "pro" ? state.place : state.simple).toHaveBeenCalledTimes(1);
  });
  it.each(["simple", "pro"])("shows a halt in the %s form with the way to take coins out", async (mode) => {
    state.status = "halted"; await open(mode); expect(await screen.findByText(T.halted)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: EXIT_RECOVERY.title })).toHaveAttribute("href", "/exit");
    await enter(mode); expect(screen.getByRole("button", { name: "Buy PDEX" })).toBeDisabled();
  });
  it("keeps the way out on the screen while it checks again", async () => {
    state.status = "halted"; await open(); await screen.findByText(T.halted);
    state.check.mockImplementationOnce(() => new Promise(() => undefined));
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.checking)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: EXIT_RECOVERY.title })).toBeInTheDocument();
  });
  it("shows no way out for a pause", async () => {
    state.status = "paused"; await open(); expect(await screen.findByText(T.paused)).toBeInTheDocument();
    expect(T.paused).toMatch(/stop/i); expect(T.paused).not.toMatch(/moment|soon/i);
    expect(screen.queryByRole("link", { name: EXIT_RECOVERY.title })).not.toBeInTheDocument();
  });
  it("keeps a failed read distinct from a known pause and clears cached open status on refresh", async () => {
    await open(); expect(await screen.findByText(T.open)).toBeInTheDocument(); await enter("simple");
    let reject!: (e: Error) => void; state.check.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.checking)).toBeInTheDocument(); expect(screen.queryByText(T.open)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy PDEX" })).toBeDisabled();
    await act(async () => { reject(new Error("offline")); });
    expect(await screen.findByText(T.failed)).toBeInTheDocument(); expect(screen.queryByText(T.paused)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("30")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.open)).toBeInTheDocument(); expect(state.simple).not.toHaveBeenCalled();
  });
  it("blocks confirmation if trading stops while the review is open", async () => {
    await open(); await screen.findByText(T.open); await enter("simple");
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const review = within(screen.getByRole("dialog")); state.status = "stopped";
    await userEvent.click(review.getByRole("button", { name: T.retry }));
    expect(await review.findByText(T.stopped)).toBeInTheDocument();
    expect(review.getByRole("button", { name: "Buy PDEX" })).toBeDisabled();
    expect(state.unlock).not.toHaveBeenCalled(); expect(state.simple).not.toHaveBeenCalled();
  });
  it.each(["simple", "pro"])("rechecks the current gate when a delayed %s unlock action resumes", async (mode) => {
    state.deferUnlock = true; await open(mode); await screen.findByText(T.open); await enter(mode);
    await userEvent.click(screen.getByRole("button", { name: "Buy PDEX" }));
    const review = within(screen.getByRole("dialog"));
    await userEvent.click(review.getByRole("button", { name: mode === "simple" ? "Buy PDEX" : "Place order" }));
    expect(state.pending).not.toBeNull();
    state.status = "paused"; await userEvent.click(review.getByRole("button", { name: T.retry })); await review.findByText(T.paused);
    await act(async () => { await state.pending!(); });
    expect(state.simple).not.toHaveBeenCalled(); expect(state.place).not.toHaveBeenCalled();
    if (mode === "simple") expect(screen.getByRole("dialog")).toBeInTheDocument();
    else expect(screen.getByDisplayValue("30")).toBeInTheDocument();
  });
  it.each([ORDER_READINESS_MAX_AGE_MS, -1])("expires cached readiness after a clock change of %i ms", async (change) => {
    const now = Date.now(); vi.spyOn(Date, "now").mockReturnValue(now);
    const view = await open(); await screen.findByText(T.open); await enter("simple");
    vi.mocked(Date.now).mockReturnValue(now + change); view.redraw();
    expect(await screen.findByText(T.stale)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy PDEX" })).toBeDisabled(); expect(state.unlock).not.toHaveBeenCalled();
  });
  it("cancels the public read on leaving the trade page", async () => {
    state.check.mockImplementation(() => new Promise(() => undefined));
    const view = await open(); await screen.findByText(T.loading);
    expect(state.check).toHaveBeenCalledTimes(1); const signal = state.check.mock.calls[0][0] as AbortSignal;
    view.unmount(); await waitFor(() => expect(signal.aborted).toBe(true));
    expect(state.simple).not.toHaveBeenCalled();
  });
});

it.each(["simple", "pro"])("uses the approved attention edge and readable recovery controls when %s trading stops", async mode => {
  state.status = "halted";
  await open(mode);
  const halted = await screen.findByText(T.halted);
  expect(halted).toHaveAttribute("role", "status");
  expect.soft(halted).toHaveClass("text-text", "border-l-2", "border-attention/45");
  expect.soft(halted).not.toHaveClass("text-accent-2");
  const exit = screen.getByRole("link", { name: EXIT_RECOVERY.title });
  expect(exit).toHaveAttribute("href", "/exit");
  const retry = screen.getByRole("button", { name: T.retry });
  for (const action of [exit, retry]) {
    expect.soft(action).toHaveClass("text-text", "underline", "min-h-[44px]");
    expect.soft(action).not.toHaveClass("text-accent-2");
  }
  await enter(mode);
  expect(screen.getByRole("button", { name: S.buyButton("PDEX") })).toBeDisabled();
  state.status = "open";
  retry.focus();
  await userEvent.keyboard("{Enter}");
  const ready = await screen.findByText(T.open);
  expect(ready).toHaveClass("text-muted");
  expect(ready).not.toHaveClass("border-attention/45");
  expect(screen.queryByRole("link", { name: EXIT_RECOVERY.title })).toBeNull();
  expect(screen.getByDisplayValue("30")).toBeVisible();
  expect(screen.getByRole("button", { name: S.buyButton("PDEX") })).toBeEnabled();
  expect(state.unlock).not.toHaveBeenCalled();
  expect(state.place).not.toHaveBeenCalled();
  expect(state.simple).not.toHaveBeenCalled();
});

it("keeps the first readiness check neutral before showing a failed read", async () => {
  let fail!: (reason: Error) => void;
  state.check.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  await open();
  const loading = await screen.findByText(T.loading);
  expect.soft(loading).toHaveClass("text-muted");
  expect(loading).not.toHaveClass("border-attention/45");
  expect(screen.getByRole("button", { name: T.retry })).toBeDisabled();
  fail(new Error("offline"));
  const error = await screen.findByText(T.failed);
  expect.soft(error).toHaveClass("text-text", "border-l-2", "border-attention/45");
  expect(screen.getByRole("button", { name: T.retry })).toBeEnabled();
  expect(state.unlock).not.toHaveBeenCalled();
});
