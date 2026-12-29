import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { HashRouter, MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { SetPriceTrade } from "./SetPriceTrade";
import { PRICE_DRAFT as P } from "@/copy/priceDraft";
import { PRICED_ORDER as T } from "@/copy/pricedOrder";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { DEVICE_TRADE as D } from "@/copy/deviceTrade";
import type { LocalDeviceProblem } from "@/lib/trade/deviceProblem";
import { VenueError } from "@/venue/errors";
import type { Market } from "@orderbook/core/utils/orderbookService";

const state = vi.hoisted(() => ({ connected: true, ready: true, fundsState: "ready", free: "30", locked: false,
  held: null as null | (() => Promise<void>), send: vi.fn(), refresh: vi.fn(), connect: vi.fn(),
  issue: null as LocalDeviceProblem | null, balanceError: null as unknown }));
vi.mock("@orderbook/core/hooks", () => ({
  useFunds: () => ({ balances: [{ asset: { id: "quote" }, free: Number(state.free), freeText: state.free },
    { asset: { id: "base" }, free: 12.35, freeText: "12.35" }], tradingBalanceState: state.fundsState, tradingBalanceError: state.balanceError, refreshTradingBalance: state.refresh }),
  useSimpleOrder: () => ({ mutateAsync: state.send }),
}));
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({
  state: state.ready ? "open" : "paused", ready: state.ready, canSubmit: () => state.ready, refresh: vi.fn(), checking: false,
}) }));
vi.mock("@/lib/account/useIsConnected", () => ({ useIsConnected: () => state.connected }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: state.connect }) }));
vi.mock("@/lib/account/useSigningGate", async () => {
  const { useState } = await import("react");
  return { useSigningGate: () => {
    const [unlockFor, setUnlockFor] = useState<string | null>(null);
    return { issue: state.issue, unlockFor, pair: undefined, blocked: null,
      run: async (action: () => Promise<void>) => { if (state.locked) { state.held = action; setUnlockFor("key"); } else await action(); },
      onDismiss: () => { state.held = null; setUnlockFor(null); },
      onUnlocked: async () => { const action = state.held; state.held = null; setUnlockFor(null); await action?.(); },
    };
  } };
});
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: ({ open, onClose, onUnlocked, purpose }: any) => open ?
  <div><p>{purpose}</p><button onClick={onClose}>Cancel unlock</button><button onClick={onUnlocked}>Unlock test key</button></div> : null }));
vi.mock("./ResultBalances", () => ({ ResultBalances: () => <p>Checked funds</p> }));
const market = { id: "base-quote", baseAsset: { id: "base", ticker: "BASE", decimal: 12 }, quoteAsset: { id: "quote", ticker: "QUOTE", decimal: 6 },
  orderTerms: { lot: "100000000000", tick: "10", minNotional: "5000000" } } as Market;
function open(side: "buy" | "sell" = "buy", Router = MemoryRouter as typeof MemoryRouter | typeof HashRouter) {
  const close = vi.fn(), done = vi.fn(), apply = vi.fn();
  const ui = (current: Market | undefined) => <Router><SetPriceTrade market={current}
    source={{ side, typed: side === "buy" ? "30.01" : "12.35" }} replaces={false} onClose={close} onDone={done} onApply={apply} /></Router>;
  const view = render(ui(market));
  fireEvent.change(screen.getByRole("textbox", { name: P.price("BASE", "QUOTE") }), { target: { value: "0.8" } });
  return { ...view, close, done, apply, refresh: (current: Market = market) => view.rerender(ui(current)), loseMarket: () => view.rerender(ui(undefined)) };
}
const review = () => fireEvent.click(screen.getByRole("button", { name: T.review }));
const confirm = () => fireEvent.click(screen.getByRole("button", { name: T.confirm }));
beforeEach(() => {
  vi.clearAllMocks(); state.connected = true; state.ready = true; state.fundsState = "ready"; state.free = "30";
  state.locked = false; state.held = null;
  state.issue = null; state.balanceError = null;
  state.send.mockResolvedValue({ orderId: 40, outcome: "resting", restingBase: "37.5", base: "0", quote: "0", fee: "0", feeIn: "base" });
});
it("reviews an exact buy and places it in Simple with GTC only after a second action", async () => {
  const { done, apply } = open();
  expect(screen.getByRole("button", { name: T.review })).toBeEnabled(); review();
  const dialog = within(screen.getByRole("dialog", { name: T.reviewTitle }));
  expect(dialog.getByText("30 QUOTE")).toBeInTheDocument(); expect(dialog.getByText("37.5 BASE")).toBeInTheDocument();
  expect(dialog.getByText(T.held)).toBeInTheDocument(); expect(dialog.getByText(T.priceNote)).toBeInTheDocument();
  expect(state.send).not.toHaveBeenCalled(); confirm();
  expect(await screen.findByText(T.placed)).toBeInTheDocument();
  expect(state.send).toHaveBeenCalledOnce();
  expect(state.send).toHaveBeenCalledWith({ market, side: "Bid", type: "LIMIT", amount: "37.5", price: "0.8", tif: "gtc" });
  expect(screen.getByText(T.waitingBuy("37.5", "BASE"))).toBeInTheDocument();
  expect.soft(screen.getByRole("link", { name: T.orders })).toHaveClass("text-text", "underline");
  expect(screen.getByRole("link", { name: T.orders })).toHaveAttribute("href", "/wallet/activity?tab=orders");
  expect(screen.queryByRole("button", { name: T.edit })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: S.done })); expect(done).toHaveBeenCalledOnce(); expect(apply).not.toHaveBeenCalled();
});
it("preserves edited input on Back and submits the sell amount in base coin", async () => {
  open("sell"); review(); fireEvent.click(screen.getByRole("button", { name: T.edit }));
  expect(screen.getByRole("textbox", { name: P.sellAmount("BASE") })).toHaveValue("12.35");
  expect(screen.getByRole("textbox", { name: P.price("BASE", "QUOTE") })).toHaveValue("0.8");
  review(); confirm(); await screen.findByText(T.placed);
  expect(state.send).toHaveBeenCalledWith(expect.objectContaining({ side: "Ask", amount: "12.3", price: "0.8", tif: "gtc" }));
});
it("keeps draft handoff available without funds, but requires a wallet and funds to place", () => {
  state.connected = false; const { refresh, apply } = open();
  fireEvent.click(screen.getByRole("button", { name: T.connect })); expect(state.connect).toHaveBeenCalledWith(true);
  expect(screen.getByRole("button", { name: T.review })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: P.apply })); expect(apply).toHaveBeenCalledOnce();
  state.connected = true; state.fundsState = "failed"; refresh();
  expect(screen.getByText(T.funds)).toBeInTheDocument(); expect(screen.getByRole("button", { name: T.review })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: T.checkFunds })); expect(state.refresh).toHaveBeenCalledOnce();
  state.fundsState = "ready"; state.free = "29.999999"; refresh();
  expect(screen.getByText(T.short("29.999999", "QUOTE"))).toBeInTheDocument();
  expect.soft(screen.getByRole("link", { name: T.addFunds })).toHaveClass("text-text", "underline");
  expect(screen.getByRole("link", { name: T.addFunds })).toHaveAttribute("href", "/wallet/deposit?asset=quote");
  state.free = "30"; refresh(); expect(screen.getByRole("button", { name: T.review })).toBeEnabled();
});
it("offers key recovery before a chosen-price review without blocking the Advanced draft handoff", () => {
  state.issue = "missingKey"; const { refresh } = open();
  expect(screen.getByText(D.reason.missingKey)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.review })).toBeDisabled();
  expect(screen.getByRole("button", { name: P.apply })).toBeEnabled();
  state.issue = null; refresh(); expect(screen.getByRole("button", { name: T.review })).toBeEnabled();
  review(); state.issue = "chooseKey"; refresh();
  expect(screen.getByText(D.reason.chooseKey)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.confirm })).toBeDisabled();
});
it("names an expired funds read instead of asking the user to keep retrying it", () => {
  state.fundsState = "failed"; state.balanceError = new VenueError({ kind: "scope_expired", message: "expired" }); open();
  expect(screen.getByText(D.reason.expired)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: T.checkFunds })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: D.manage })).toBeInTheDocument();
});
it("offers device management through IPFS hash routes after a named expiry refusal", async () => {
  state.send.mockRejectedValue(new VenueError({ kind: "rejected", reason: "ProxyExpired", message: "new words" }));
  open("buy", HashRouter); review(); confirm();
  expect(await screen.findByText(D.reason.expired)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: D.manage })).toHaveAttribute("href", "#/wallet/accounts");
  expect(screen.queryByRole("button", { name: T.edit })).not.toBeInTheDocument();
  expect(state.send).toHaveBeenCalledOnce();
});
it.each(["funds", "rules", "readiness", "disconnect"])("rechecks %s when a held unlock resumes", async kind => {
  state.locked = true; const { refresh } = open(); review(); confirm();
  expect(state.send).not.toHaveBeenCalled();
  if (kind === "funds") state.free = "29";
  if (kind === "readiness") state.ready = false;
  if (kind === "disconnect") state.connected = false;
  refresh(kind === "rules" ? { ...market, orderTerms: { ...market.orderTerms!, lot: "200000000000" } } : market);
  fireEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
  await act(async () => {}); expect(state.send).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: T.reviewTitle })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.confirm })).toBeDisabled();
});
it("discards a dismissed or unmounted held action", async () => {
  state.locked = true; const { unmount } = open(); review(); confirm();
  fireEvent.click(screen.getByRole("button", { name: "Cancel unlock" })); expect(state.held).toBeNull();
  confirm(); const late = state.held!; unmount(); await late(); expect(state.send).not.toHaveBeenCalled();
});
it("keeps the check-funds unlock separate from permission to place a trade", async () => {
  const { refresh } = open(); review(); state.free = "1"; state.locked = true; refresh();
  fireEvent.click(screen.getByRole("button", { name: T.checkFunds }));
  expect(screen.getByText(T.checkPurpose)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Unlock test key" }));
  await act(async () => {});
  expect(state.refresh).toHaveBeenCalledOnce(); expect(state.send).not.toHaveBeenCalled();
});
it("links to order checks through IPFS hash routes", async () => {
  state.send.mockRejectedValue(new VenueError({ kind: "network", message: "lost" }));
  open("buy", HashRouter); review(); confirm();
  await screen.findByText(S.unknownResult);
  expect(screen.getByRole("link", { name: T.orders })).toHaveAttribute("href", "#/wallet/activity?tab=orders&check=trade");
});
it("blocks a review whose market details disappear and keeps Edit reachable", () => {
  const { loseMarket } = open(); review(); loseMarket();
  expect(screen.getByText(T.changed)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.confirm })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: T.edit }));
  expect(screen.getByText(P.detailsError)).toBeInTheDocument();
});
it("blocks duplicate sends, edits and dismissal until the reply arrives", async () => {
  let finish!: (value: unknown) => void; state.send.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { close } = open(); review();
  const button = screen.getByRole("button", { name: T.confirm });
  act(() => { button.click(); button.click(); });
  const sheet = screen.getByRole("dialog"); fireEvent.keyDown(sheet, { key: "Escape" });
  expect(close).not.toHaveBeenCalled(); expect(screen.queryByRole("button", { name: T.edit })).not.toBeInTheDocument();
  expect(state.send).toHaveBeenCalledOnce();
  await act(async () => { finish({ orderId: 40, outcome: "all", base: "37.5", quote: "30", fee: "0", feeIn: "base" }); });
  expect(screen.getByText("You bought 37.5 BASE for 30 QUOTE.")).toBeInTheDocument();
});
it.each(["network", "rejected"])("distinguishes a %s result and its safe next action", async kind => {
  state.send.mockRejectedValue(new VenueError({ kind: kind as "network" | "rejected", message: "reply", reason: "InsufficientBalance" }));
  open(); review(); confirm();
  await screen.findByRole("dialog", { name: T.resultTitle });
  if (kind === "network") {
    expect(screen.getByText(S.unknownResult)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: D.manage })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: T.orders })).toHaveAttribute("href", "/wallet/activity?tab=orders&check=trade");
  } else expect(screen.getByRole("button", { name: T.edit })).toBeInTheDocument();
  expect(state.send).toHaveBeenCalledOnce();
});
