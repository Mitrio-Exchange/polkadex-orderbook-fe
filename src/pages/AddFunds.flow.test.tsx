import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { TERMS } from "@/copy/terms";
import { WALLET } from "@/lib/routes/wallet";
import { WALLET_REMAINDER } from "@/copy/walletRemainder";
import { DEPOSIT_RECOVERY as R } from "@/copy/depositRecovery";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: mock.saved, loading: false, failed: mock.recoveryFailed }) }));
vi.mock("@orderbook/core/hooks/useLocalDepositLimit", () => ({ useLocalDepositLimit: (_main: string, id: string) => {
  const row = (mock.funds as { asset: { id: string; decimal: number }; onChainBalance: string }[]).find(r => r.asset.id === id);
  const balance = row ? textUnits(row.onChainBalance, row.asset.decimal) : null;
  return { limit: balance === null ? null : { balance, minimum: 1n, max: balance > 1n ? balance - 1n : 0n, blocked: balance === 0n ? "empty" : balance === 1n ? "minimum" : null }, loading: false, failed: false };
} }));
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Deposit } from "./Deposit";
import { Transfer } from "./Transfer";
import { TransferForm } from "@/components/wallet/TransferForm";
import { TransferReference, TransferResult } from "@/components/wallet/TransferResult";
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { fundingState } from "@/lib/wallet/fundingDraft";
import { textUnits } from "@orderbook/core/utils/orderbookService/venue/units";
import { useState } from "react";
import { SimpleTrade } from "@/features/simpleTrade/SimpleTrade";
vi.mock("@/features/simpleTrade/RecentPrices", () => ({ RecentPrices: () => null }));
vi.mock("@/features/simpleTrade/WaitingTrades", () => ({ WaitingTrades: () => null }));
import type { SimpleDraft } from "@/lib/trade/draft";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { DEVICE_TRADE } from "@/copy/deviceTrade";

const mock = vi.hoisted(() => ({ onTheWay: undefined as unknown, asked: undefined as unknown, issue: null as string | null, gate: vi.fn(), recoveryFailed: false, tradingState: "ready", ask: "0.8", readTrading: vi.fn(), connected: true, saved: null as { hash: string; outcome: { state: "unknown" } | { state: "finalized"; hash: string; blockHash: string; ingressNonce: string }; assetId?: string; units: string; decimals: number; ticker: string } | null, owner: "wallet-a", signer: "wallet-a", funds: [] as unknown[], deposit: vi.fn(), withdraw: vi.fn(), order: vi.fn(), pending: false, progress: "waiting", progressLoading: false, refresh: vi.fn() }));
const context = { mainAddress: "wallet-a", genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" };
const assets = [ { id: "native", ticker: "PDEX", decimal: 12 }, { id: "local:7", ticker: "USDT", decimal: 6 } ];
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" } }, venueNative: { id: "native", symbol: "PDEX", decimals: 12 } }));
vi.mock("@orderbook/core/hooks", () => ({
  useSimpleBook: () => {
    const readCurrent = () => ({ asks: [[mock.ask, "1000"]], bids: [["0.79", "1000"]] });
    return { levels: readCurrent(), readCurrent };
  },
  useSimpleOrder: () => ({ mutateAsync: mock.order, isPending: false }),
  useFunds: (options?: { onTheWay?: string }) => (mock.asked = options?.onTheWay ?? mock.asked, { balances: mock.funds, walletBalanceState: "ready", tradingBalanceState: mock.tradingState, refreshTradingBalance: mock.readTrading, onTheWay: mock.onTheWay }),
  useDeposit: () => ({ mutateAsync: mock.deposit, loading: mock.pending }),
  useWithdraw: () => ({ mutateAsync: mock.withdraw, loading: false }),
  useTransactionFee: () => ({ fee: 0.0128, feeText: "0.0128", success: true, loading: false }),
}));
vi.mock("@orderbook/core/hooks/useOrderReadiness", () => ({ useOrderReadiness: () => ({ state: "open", ready: true, canSubmit: () => true, refresh: vi.fn() }) }));
vi.mock("@/lib/account/useIsConnected", () => ({ useIsConnected: () => mock.connected }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ issue: mock.issue, run: (fn: () => Promise<void>) => { mock.gate(); return fn(); }, unlockFor: null }) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
vi.mock("@orderbook/core/hooks/useResultBalances", () => ({ useResultBalances: vi.fn() }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({ useOrderbookService: () => ({ assets, isReady: true }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.owner, tradeAddress: "key" } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({ localTradingAccounts: [{ address: "key" }], selectedWallet: { address: mock.signer } }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api: { consts: { balances: { existentialDeposit: { toString: () => "1000000000" } } } } }) }));
vi.mock("@/lib/wallet/depositExtrinsic", () => ({ depositExtrinsic: vi.fn(() => null) }));

vi.mock("@orderbook/core/hooks/useDepositProgress", () => ({ useDepositProgress: () => ({ state: mock.progress, checking: mock.progressLoading, refresh: mock.refresh }) }));

beforeEach(() => {
  mock.onTheWay = { toExchange: new Map(), toWallet: null }; mock.asked = undefined; mock.issue = null; mock.gate.mockReset(); mock.recoveryFailed = false; mock.tradingState = "ready"; mock.ask = "0.8"; mock.readTrading.mockReset(); mock.connected = true; mock.saved = null; mock.progress = "waiting"; mock.progressLoading = false; mock.refresh.mockReset(); mock.owner = mock.signer = "wallet-a"; mock.pending = false;
  mock.funds = assets.map((asset) => ({ asset, free: 0, freeText: "0", onChainBalance: "100" }));
  mock.deposit.mockReset().mockResolvedValue(undefined); mock.withdraw.mockReset(); mock.order.mockReset();
});
function TradeForm() {
  const [draft, setDraft] = useState<SimpleDraft>({ side: "buy", typed: "" });
  const market = { id: "native-local:7", name: "PDEX/USDT", baseAsset: assets[0], quoteAsset: assets[1], price_tick_size: 0.0001,
    qty_step_size: 0.1, minVolume: 1, minNotionalText: "1", takerFeeBps: 20 };
  return <SimpleTrade market={market as never} draft={draft} setDraft={setDraft} onAdvanced={vi.fn()} />;
}
function BridgeDestination() {
  return <output>{JSON.stringify(useLocation().state?.addFunds ?? null)}</output>;
}
function open({ amount = "17.7", asset = "local:7", path = "/wallet/deposit", state }: { amount?: string; asset?: string; path?: string; state?: unknown } = {}) {
  const ui = () => <MemoryRouter initialEntries={[{ pathname: path, search: `?asset=${encodeURIComponent(asset)}&direction=to-trading`, state: state ?? fundingState(context, asset, amount) }]}>
    <Routes><Route path="/wallet/bridge" element={<BridgeDestination />} /><Route path="/trading" element={<TradeForm />} /><Route path="/wallet/deposit" element={<Deposit />} /><Route path="/wallet/transfer" element={<Transfer />} /></Routes>
  </MemoryRouter>;
  const view = render(ui()); return { ...view, redraw: () => view.rerender(ui()) };
}
it("opens funding over the original Simple trade with the exact shortfall and one wallet confirmation", async () => {
  mock.funds = assets.map(asset => ({ asset, free: 12.3, freeText: "12.3", onChainBalance: "100" }));
  open({ path: "/trading", state: {} });
  await userEvent.type(screen.getByRole("textbox"), "30");
  await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
  const sheet = await screen.findByRole("dialog", { name: S.addFunds });
  const form = within(sheet);
  await act(() => vi.dynamicImportSettled());
  expect(await form.findByDisplayValue("17.7")).toBeVisible();
  expect(form.getByRole("combobox")).toHaveValue("local:7");
  expect(form.getByRole("combobox")).toBeDisabled();
  expect(form.queryByRole("button", { name: M.toWallet })).toBeNull();
  expect(form.getByText(WALLET_REMAINDER.about("82.3", "USDT"))).toBeVisible();
  expect(form.getByText(T.feeEstimate("0.0128", "PDEX"))).toBeVisible();
  expect(form.getByRole("button", { name: M.confirm })).toBeEnabled();
  expect(screen.getByDisplayValue("30")).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});

async function openFunding() {
  const view = open({ path: "/trading", state: {} });
  await userEvent.type(screen.getByRole("textbox"), "30");
  await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
  const sheet = await screen.findByRole("dialog", { name: S.addFunds });
  return { view, sheet, form: within(sheet) };
}
it("names both transfer endpoints above the locked coin without changing the Simple draft", async () => {
  mock.funds = assets.map(asset => ({ asset, free: 12.3, freeText: "12.3", onChainBalance: "100" }));
  const { form, sheet } = await openFunding();
  const coin = await form.findByRole("combobox", { name: M.coin });
  expect(coin).toBeDisabled();
  expect(coin).toHaveValue("local:7");
  expect(sheet.querySelector(":scope > .simple-funding")).toContainElement(coin);
  const amount = form.getByRole("textbox", { name: M.amount });
  expect(amount).toHaveValue("17.7");
  const from = form.getByText("From", { selector: "dt" });
  const to = form.getByText("To", { selector: "dt" });
  expect(from.nextElementSibling).toBe(form.getByText(M.inWallet, { selector: "dd" }));
  expect(to.nextElementSibling).toBe(form.getByText(M.ready, { selector: "dd" }));
  expect(to.compareDocumentPosition(coin) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await userEvent.click(amount);
  expect(amount).toHaveFocus();
  expect(amount).toHaveValue("17.7");
  expect(screen.getByDisplayValue("30")).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});

it("keeps the locked coin and amount through an unavailable transfer coin list", async () => {
  const { form, view } = await openFunding();
  const picker = await form.findByRole("combobox", { name: M.coin });
  const amount = form.getByRole("textbox", { name: M.amount });
  const original = mock.funds;
  expect(amount).toHaveValue("30");
  mock.funds = [original[0]];
  view.redraw();
  expect(picker).toBeDisabled();
  expect(picker).toHaveValue("");
  expect.soft(picker).toHaveDisplayValue("Trade coin not listed");
  expect.soft(form.queryByText(T.chooseCoin)).toBeNull();
  expect.soft(form.queryByText(M.chooseCoin)).toBeNull();
  expect.soft(form.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect.soft(amount).toBeDisabled();
  expect(amount).toHaveValue("30");
  mock.funds = original;
  view.redraw();
  expect(picker).toHaveValue("local:7");
  expect(picker).toBeDisabled();
  expect(amount).toHaveValue("30");
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});

it("keeps the fixed Add funds coin ID readable beside a matching ticker", async () => {
  mock.funds.push({ asset: { ...assets[1], id: "local:18" }, freeText: "0", onChainBalance: "1" });
  const { form } = await openFunding();
  const coin = await form.findByRole("combobox", { name: M.coin });
  expect(coin).toBeDisabled();
  expect(coin).toHaveValue("local:7");
  expect(coin).toHaveDisplayValue("USDT (local:7)");
  expect(form.queryByText("USDT (local:18)", { selector: ":not(option)" })).not.toBeInTheDocument();
  expect(form.queryByText("USDT (local:7)", { selector: ":not(option)" })).toBeVisible();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});

it("keeps signing progress in the funding sheet and prevents dismissal or a duplicate send while busy", async () => {
  let finish!: (receipt: unknown) => void;
  mock.deposit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { sheet, form } = await openFunding();
  const confirm = form.getByRole("button", { name: M.confirm });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledOnce());
  const args = mock.deposit.mock.calls[0][0];
  expect(args).toMatchObject({ asset: { id: "local:7" }, amount: "30", account: { address: "wallet-a" } });
  act(() => args.onProgress("wallet"));
  expect(form.getByText(P.wallet)).toBeVisible();
  fireEvent.keyDown(sheet, { key: "Escape" });
  expect(form.getByRole("button", { name: S.back })).toBeDisabled();
  expect(sheet).toBeVisible();
  await act(async () => finish({ state: "finalized", hash: "0x" + "ab".repeat(32), blockHash: "0x" + "cd".repeat(32), ingressNonce: "4" }));
  expect(form.getByText(P.finalized)).toBeVisible();
  expect(form.getByText(P.waiting)).toBeVisible();
  expect(form.queryByText(P.applied)).toBeNull();
  expect(mock.order).not.toHaveBeenCalled();
});
it("closes funding immediately on disconnect even if the wallet provider still holds its old addresses", async () => {
  const { view } = await openFunding();
  mock.connected = false;
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.deposit).not.toHaveBeenCalled();
  mock.connected = true;
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("invalidates an open funding sheet and its pending wallet callback when the account changes", async () => {
  let finish!: (receipt: unknown) => void;
  mock.deposit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { view, form } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  const controls = mock.deposit.mock.calls[0][0];
  mock.owner = mock.signer = "wallet-b";
  view.redraw();
  expect(controls.canSend()).toBe(false);
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => finish({ state: "unknown" }));
  mock.owner = mock.signer = "wallet-a";
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.order).not.toHaveBeenCalled();
});
it("shows the saved transfer on reopening in one expandable status and prevents another deposit", async () => {
  mock.saved = { hash: "0x" + "ab".repeat(32), outcome: { state: "unknown" }, units: "30000000", decimals: 6, ticker: "USDT" };
  const { form } = await openFunding();
  const summary = form.getByText(R.pending, { selector: "summary" });
  expect(summary).toHaveClass("min-h-[44px]");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(form.queryByRole("button", { name: M.confirm })).toBeNull();
  await userEvent.click(summary);
  expect(form.getByRole("button", { name: R.check })).toBeVisible();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});
describe("coins that are already on the way to the exchange", () => {
  const start = async (coming: string) => {
    mock.onTheWay = { toExchange: new Map([["local:7", coming]]), toWallet: null };
    open({ path: "/trading", state: {} });
    await userEvent.type(screen.getByRole("textbox"), "30");
  };
  it("asks only for what is still missing", async () => {
    await start("12.3");
    expect(screen.getByText(S.onTheWay("12.3", "USDT"))).toBeVisible(); expect(screen.queryByText(S.waitForIt)).toBeNull();
    expect(mock.asked).toBe("deposits");
    await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
    expect(await within(await screen.findByRole("dialog", { name: S.addFunds })).findByDisplayValue("17.7")).toBeVisible();
  });
  it("suggests no second transfer when they cover the trade", async () => {
    await start("30");
    expect(screen.getByText(S.onTheWay("30", "USDT"))).toBeVisible(); expect(screen.getByText(S.waitForIt)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
    const form = within(await screen.findByRole("dialog", { name: S.addFunds }));
    expect(await form.findByRole("combobox")).toHaveValue("local:7");
    expect(form.queryByDisplayValue("30")).toBeNull();
    expect(form.getByRole("button", { name: M.confirm })).toBeDisabled();
  });
  it.each(["this coin", "every coin"])("suggests no amount when it cannot read how much of %s is on the way", async part => {
    mock.onTheWay = { toExchange: part === "this coin" ? new Map([["local:7", null]]) : null, toWallet: null };
    open({ path: "/trading", state: {} });
    expect(screen.queryByText(S.onTheWayUnknown("USDT"))).toBeNull();
    await userEvent.type(screen.getByRole("textbox"), "30");
    expect(screen.getByText(S.onTheWayUnknown("USDT"))).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
    const form = within(await screen.findByRole("dialog", { name: S.addFunds }));
    expect(await form.findByRole("combobox")).toHaveValue("local:7");
    expect(form.queryByDisplayValue("30")).toBeNull();
  });
});
it("shows an uncertain transfer inside a trade as one line that opens", async () => {
  mock.deposit.mockImplementationOnce(async () => {
    mock.saved = { hash: "0x" + "ab".repeat(32), assetId: "local:7", outcome: { state: "unknown" }, units: "30000000", decimals: 6, ticker: "USDT" };
    return { state: "unknown", hash: mock.saved.hash };
  });
  const { form } = await openFunding();
  form.getByRole("button", { name: M.confirm }).focus();
  await userEvent.keyboard("{Enter}");
  const summary = await form.findByText(R.pending, { selector: "summary" });
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(summary).toHaveFocus();
  await userEvent.click(summary);
  expect(form.getByRole("button", { name: R.check })).toBeVisible();
});
it("opens the line by itself once the transfer is known to be through", async () => {
  mock.progress = "applied"; mock.readTrading.mockResolvedValue(null);
  const hash = "0x" + "ab".repeat(32);
  mock.deposit.mockImplementationOnce(async () => {
    mock.saved = { hash, assetId: "local:7", outcome: { state: "unknown" }, units: "30000000", decimals: 6, ticker: "USDT" };
    return { state: "unknown", hash };
  });
  const { view, form } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  expect((await form.findByText(R.pending, { selector: "summary" })).closest("details")).not.toHaveAttribute("open");
  mock.saved = { ...mock.saved!, outcome: { state: "finalized", hash, blockHash: "0x" + "cd".repeat(32), ingressNonce: "4" } };
  view.redraw();
  expect(form.getByText(R.title, { selector: "summary" }).closest("details")).toHaveAttribute("open");
  expect(await form.findByText(S.fundedBalanceUnknown)).toBeVisible();
});
it("stays quiet about coins on the way while the first read runs, and still suggests no amount", async () => {
  mock.onTheWay = { toExchange: null, toWallet: null, reading: true };
  open({ path: "/trading", state: {} });
  await userEvent.type(screen.getByRole("textbox"), "30");
  expect(screen.queryByText(S.onTheWayUnknown("USDT"))).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
  const form = within(await screen.findByRole("dialog", { name: S.addFunds }));
  expect(await form.findByRole("combobox")).toHaveValue("local:7");
  expect(form.queryByDisplayValue("30")).toBeNull();
});
it("unlocks the device before it checks the funded balance again", async () => {
  mock.progress = "applied"; mock.readTrading.mockResolvedValueOnce(null);
  mock.deposit.mockImplementationOnce(async () => ({ state: "finalized", hash: "0x" + "ab".repeat(32), blockHash: "0x" + "cd".repeat(32), ingressNonce: "4" }));
  const { form } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  expect(await form.findByText(S.fundedBalanceUnknown)).toBeVisible();
  expect(mock.gate).not.toHaveBeenCalled();
  mock.readTrading.mockResolvedValueOnce([{ asset: assets[1], free: 1, freeText: "1", reserved: 0 }]);
  await userEvent.click(form.getByRole("button", { name: S.retryFundedBalance }));
  expect(mock.gate).toHaveBeenCalledOnce();
  expect(await form.findByText(S.fundedBalanceShort)).toBeVisible();
});
it("says inside the funding sheet why this device cannot check the balance", async () => {
  const { view, form } = await openFunding();
  mock.issue = "locked"; view.redraw();
  expect(screen.getAllByText(DEVICE_TRADE.reason.locked)).toEqual([form.getByText(DEVICE_TRADE.reason.locked)]);
  await userEvent.click(form.getByRole("button", { name: DEVICE_TRADE.checkFunds }));
  expect(mock.gate).toHaveBeenCalledOnce(); expect(mock.readTrading).toHaveBeenCalledOnce();
});
const fundedReceipt = { state: "finalized", hash: "0x" + "ab".repeat(32), blockHash: "0x" + "cd".repeat(32), ingressNonce: "4" };
it("does not request another check while the exchange update is pending", async () => {
  mock.progressLoading = true;
  render(<MemoryRouter><TransferResult result={{
    outcome: { ...fundedReceipt, state: "finalized" }, amount: "30", ticker: "USDT",
    context: { ...context, gatewayUrl: "/venue" },
  }} /></MemoryRouter>);
  const action = screen.getByRole("button", { name: P.check });
  action.focus();
  await userEvent.keyboard("{Enter}");
  await userEvent.click(action);
  expect(mock.refresh).not.toHaveBeenCalled();
  expect(action).toHaveFocus();
});

it("exposes the funded review action in a transfer result only after the progress check settles", () => {
  const ui = () => <MemoryRouter><TransferResult back={vi.fn()} result={{
    outcome: { ...fundedReceipt, state: "finalized" }, amount: "30", ticker: "USDT",
    context: { ...context, gatewayUrl: "/venue" },
  }} afterApplied={<button>Check available funds</button>} /></MemoryRouter>;
  mock.progress = "applied"; mock.progressLoading = true;
  const view = render(ui());
  expect(screen.queryByRole("button", { name: "Check available funds" })).toBeNull();
  mock.progressLoading = false;
  view.rerender(ui());
  expect(screen.getByRole("button", { name: "Check available funds" })).toBeVisible();
});
it("passes the current receipt action through the saved transfer result without acknowledging it", async () => {
  mock.deposit.mockResolvedValue(fundedReceipt);
  const draft = fundingState(context, "local:7", "30")!.addFunds;
  const ui = () => <MemoryRouter><TransferForm mainAddress={context.mainAddress} draft={draft} onFundingBusy={vi.fn()}
    afterApplied={<button>Check available funds</button>} /></MemoryRouter>;
  const view = render(ui());
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(await screen.findByText(P.finalized)).toBeVisible();
  mock.saved = { hash: fundedReceipt.hash, assetId: draft.assetId, units: "30000000", decimals: 6, ticker: "USDT",
    outcome: { ...fundedReceipt, state: "finalized" } };
  mock.progress = "applied";
  view.rerender(ui());
  expect(screen.getByRole("heading", { name: R.title })).toBeVisible();
  expect(screen.getByRole("button", { name: "Check available funds" })).toBeVisible();
});
it("opens a fresh review for the original budget only after receipt progress and a new spendable balance read", async () => {
  let finish!: (rows: unknown) => void;
  mock.readTrading.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  mock.deposit.mockResolvedValue(fundedReceipt);
  mock.order.mockReturnValue(new Promise(() => undefined));
  const { form, view } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  expect(await form.findByText(P.finalized)).toBeVisible();
  expect(form.getByText(P.waiting)).toBeVisible();
  expect(mock.readTrading).not.toHaveBeenCalled();
  mock.ask = "2";
  mock.funds = assets.map(asset => ({ asset, free: 60, freeText: "60", onChainBalance: "70" }));
  mock.progress = "applied";
  view.redraw();
  await waitFor(() => expect(mock.readTrading).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("dialog", { name: S.reviewBuy("PDEX") })).toBeNull();
  await act(async () => finish(mock.funds));
  const review = await screen.findByRole("dialog", { name: S.reviewBuy("PDEX") });
  expect(within(review).getByText(M.ready)).toBeVisible();
  expect(within(review).getByText(S.youHave("60", "USDT"))).toBeVisible();
  mock.tradingState = "stale";
  view.redraw();
  expect(within(review).getByText("Your exchange balance is out of date.")).toBeVisible();
  expect(within(review).queryByText(S.youHave("60", "USDT"))).toBeNull();
  mock.tradingState = "ready";
  mock.funds = assets.map(asset => ({ asset, free: 61, freeText: "61", onChainBalance: "70" }));
  view.redraw();
  expect(within(review).getByText(S.youHave("61", "USDT"))).toBeVisible();
  expect(screen.getByDisplayValue("30")).toBeInTheDocument();
  expect(mock.order).not.toHaveBeenCalled();
  await userEvent.click(within(review).getByRole("button", { name: S.buyButton("PDEX") }));
  expect(mock.order).toHaveBeenCalledWith(expect.objectContaining({ side: "Bid", price: "2.02", amount: "14.8" }));
});
it.each(["failed", "short", "rounded", "wrong coin"])("keeps the funding result open after a %s balance read", async kind => {
  mock.deposit.mockResolvedValue(fundedReceipt);
  const { form, view } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  expect(await form.findByText(P.finalized)).toBeVisible();
  // A cached, apparently sufficient balance must not stand in for the fresh result.
  mock.funds = assets.map(asset => ({ asset, free: 60, freeText: "60", onChainBalance: "70" }));
  mock.readTrading.mockResolvedValue(kind === "failed" ? null : [{
    asset: assets[kind === "wrong coin" ? 0 : 1], free: 30, freeText: kind === "rounded" ? undefined : kind === "short" ? "29.999999" : "30",
  }]);
  mock.progress = "applied";
  view.redraw();
  await waitFor(() => expect(mock.readTrading).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("dialog", { name: S.reviewBuy("PDEX") })).toBeNull();
  expect(form.getByText(P.finalized)).toBeVisible();
  expect(await form.findByText(kind === "short" ? S.fundedBalanceShort : S.fundedBalanceUnknown)).toBeVisible();
  expect(mock.order).not.toHaveBeenCalled();
  expect(mock.deposit).toHaveBeenCalledOnce();
});

it("retries a failed funded balance check without sending funds again and clears the review on a wallet switch", async () => {
  const { view, form } = await openFunding();
  mock.readTrading.mockResolvedValueOnce(null);
  mock.deposit.mockResolvedValue(fundedReceipt);
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  mock.progress = "applied";
  view.redraw();
  const retry = await form.findByRole("button", { name: "Check trading funds again" });
  mock.funds = assets.map(asset => ({ asset, free: 30, freeText: "30", onChainBalance: "70" }));
  mock.readTrading.mockResolvedValueOnce(mock.funds);
  await userEvent.click(retry);
  expect(await screen.findByRole("dialog", { name: S.reviewBuy("PDEX") })).toBeVisible();
  expect(mock.deposit).toHaveBeenCalledOnce();
  mock.owner = mock.signer = "wallet-b";
  view.redraw();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.order).not.toHaveBeenCalled();
});
it("discards a funded balance check that finishes after leaving the sheet", async () => {
  let finish!: (rows: unknown) => void;
  mock.readTrading.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { view, form } = await openFunding();
  mock.deposit.mockResolvedValue(fundedReceipt);
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  mock.progress = "applied";
  view.redraw();
  await waitFor(() => expect(mock.readTrading).toHaveBeenCalledOnce());
  await userEvent.click(form.getByRole("button", { name: S.back }));
  await act(async () => finish(assets.map(asset => ({ asset, free: 50, freeText: "50" }))));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mock.order).not.toHaveBeenCalled();
});
it.each([true, false])("offers a trade handoff from a saved receipt only when it belongs to this move (%s)", async same => {
  const { view, form } = await openFunding();
  mock.deposit.mockResolvedValue(fundedReceipt);
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  await form.findByText(P.finalized);
  const hash = same ? fundedReceipt.hash : "0x" + "ee".repeat(32);
  mock.saved = { hash, assetId: "local:7", outcome: { ...fundedReceipt, state: "finalized", hash }, units: "30000000", decimals: 6, ticker: "USDT" };
  mock.progress = "applied";
  mock.funds = assets.map(asset => ({ asset, free: 35, freeText: "35", onChainBalance: "70" }));
  mock.readTrading.mockResolvedValue(mock.funds);
  view.redraw();
  if (same) expect(await screen.findByRole("dialog", { name: S.reviewBuy("PDEX") })).toBeVisible();
  else {
    const summary = form.getByText(R.title, { selector: "summary" });
    expect(summary).toHaveClass("min-h-[44px]");
    await userEvent.click(summary);
    expect(form.getByText(P.applied)).toBeVisible();
    expect(mock.readTrading).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: S.reviewBuy("PDEX") })).toBeNull();
  }
  expect(mock.order).not.toHaveBeenCalled();
});
describe("reloading the Simple funding tracker", () => {
  const hash = "0x" + "a1".repeat(32);
  const ui = () => <HashRouter><Routes><Route path="/trading" element={<TradeForm />} /></Routes></HashRouter>;
  async function sendAndReload(setJournal: () => void) {
    window.history.replaceState(null, "", "/#/trading");
    const view = render(ui());
    try {
      mock.deposit.mockResolvedValue({ state: "unknown", hash });
      await userEvent.type(screen.getByRole("textbox"), "30");
      await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
      const sheet = await screen.findByRole("dialog", { name: S.addFunds });
      await userEvent.click(await within(sheet).findByRole("button", { name: M.confirm }));
      expect(await within(sheet).findByText(P.unknown)).toBeVisible();
    } finally { view.unmount(); }
    setJournal();
    return render(ui());
  }
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("says once why this device cannot trade while the tracker is open", async () => {
    mock.issue = "locked";
    mock.saved = null;
    await sendAndReload(() => { mock.recoveryFailed = true; });
    await screen.findByRole("dialog", { name: S.addFunds });
    expect(screen.getAllByText(DEVICE_TRADE.reason.locked)).toHaveLength(1);
  });
  it("restores an uncertain transfer and its original budget without submitting again", async () => {
    const view = await sendAndReload(() => {
      mock.saved = { hash, assetId: "local:7", outcome: { state: "unknown" }, units: "30000000", decimals: 6, ticker: "USDT" };
    });
    const tracker = await screen.findByRole("dialog", { name: S.addFunds });
    const summary = await within(tracker).findByText(R.pending, { selector: "summary" });
    expect(summary).toBeVisible();
    expect(summary).toHaveClass("min-h-[44px]");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await userEvent.click(summary);
    expect(within(tracker).getByRole("button", { name: R.check })).toBeVisible();
    expect(within(tracker).queryByRole("button", { name: M.confirm })).toBeNull();
    expect(screen.getByDisplayValue("30")).toBeInTheDocument();
    expect(window.location.hash).toBe("#/trading");
    expect(mock.readTrading).not.toHaveBeenCalled();
    expect(mock.deposit).toHaveBeenCalledOnce();
    expect(mock.order).not.toHaveBeenCalled();
    await userEvent.click(within(tracker).getByRole("button", { name: S.back }));
    expect(screen.getByRole("textbox")).toHaveValue("30");
    view.unmount();
    render(ui());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keeps the tracker read-only when its saved transfer cannot be read", async () => {
    await sendAndReload(() => { mock.recoveryFailed = true; });
    const tracker = await screen.findByRole("dialog", { name: S.addFunds });
    expect(await within(tracker).findByText(R.readFailed)).toBeVisible();
    expect(within(tracker).queryByRole("button", { name: M.confirm })).toBeNull();
    expect(mock.deposit).toHaveBeenCalledOnce();
    expect(mock.order).not.toHaveBeenCalled();
  });
  it.each(["missing", "different reference", "different coin"])("shows an unconfirmed result for a %s journal record", async kind => {
    await sendAndReload(() => {
      if (kind === "missing") return;
      const savedHash = kind === "different reference" ? fundedReceipt.hash : hash;
      mock.saved = { hash: savedHash, assetId: kind === "different coin" ? "native" : "local:7",
        outcome: { ...fundedReceipt, state: "finalized", hash: savedHash }, units: "30000000", decimals: 6, ticker: "USDT" };
      mock.progress = "applied";
    });
    const form = within(await screen.findByRole("dialog", { name: S.addFunds }));
    expect(await form.findByText(P.unknown)).toBeVisible();
    expect(form.getByText(hash)).toBeVisible();
    expect(form.getByRole("link", { name: P.activity })).toHaveClass("min-h-[44px]");
    expect.soft(form.getByRole("link", { name: P.activity })).toHaveClass("text-text", "underline", "trade-focus");
    expect(form.getByRole("link", { name: P.activity })).toHaveAttribute("href", `#${historyLink(HISTORY_TAB.deposits)}`);
    expect(form.queryByText(P.applied)).toBeNull();
    expect(form.queryByRole("button", { name: M.confirm })).toBeNull();
    expect(mock.readTrading).not.toHaveBeenCalled();
    expect(mock.deposit).toHaveBeenCalledOnce();
    expect(mock.order).not.toHaveBeenCalled();
  });
  it("restores a sell during broadcast when the wallet reconnects after the page", async () => {
    window.history.replaceState({ usr: { source: "market" } }, "", "/#/trading?view=simple");
    mock.deposit.mockReturnValue(new Promise(() => undefined));
    const view = render(ui());
    await userEvent.click(screen.getByRole("tab", { name: S.sell }));
    await userEvent.type(screen.getByRole("textbox"), "8,25");
    await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
    await userEvent.click(await screen.findByRole("button", { name: M.confirm }));
    const controls = mock.deposit.mock.calls[0][0];
    act(() => controls.onBroadcast?.(hash));
    view.unmount();
    mock.owner = mock.signer = "";
    mock.saved = { hash, assetId: "native", outcome: { ...fundedReceipt, state: "finalized", hash }, units: "8250000000000", decimals: 12, ticker: "PDEX" };
    mock.progress = "applied";
    const resumed = render(ui());
    expect(screen.queryByRole("dialog")).toBeNull();
    mock.owner = mock.signer = "wallet-a"; resumed.rerender(ui());
    const tracker = within(await screen.findByRole("dialog", { name: S.addFunds }));
    const summary = await tracker.findByText(R.title, { selector: "summary" });
    expect(summary).toHaveClass("min-h-[44px]");
    await userEvent.click(summary);
    expect(tracker.getByText(P.applied)).toBeVisible();
    expect(tracker.queryByRole("button", { name: R.done })).toBeNull();
    expect(screen.getByRole("tab", { name: S.sell })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByDisplayValue("8,25")).toBeInTheDocument();
    expect(window.location.hash).toBe("#/trading?view=simple");
    expect(window.history.state.usr.source).toBe("market");
    expect(mock.readTrading).not.toHaveBeenCalled();
    expect(mock.order).not.toHaveBeenCalled();
    expect(mock.deposit).toHaveBeenCalledOnce();
  });
  it("explains where to find a signed transfer after leaving the live funding sheet", async () => {
    mock.deposit.mockResolvedValue({ state: "unknown", hash });
    const { form } = await openFunding();
    await userEvent.click(form.getByRole("button", { name: M.confirm }));
    expect(await form.findByText("After a reload, check the saved transfer for this wallet.")).toBeVisible();
    expect(form.queryByText(P.scope)).toBeNull();
  });
  it("clears the restored budget and sheet on disconnect with retained wallet addresses", async () => {
    const view = await sendAndReload(() => { mock.recoveryFailed = true; });
    await screen.findByText(R.readFailed);
    mock.connected = false; view.rerender(ui());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("");
    mock.connected = true; view.rerender(ui());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
  it("withholds another wallet's tracker and budget", async () => {
    await sendAndReload(() => { mock.owner = mock.signer = "wallet-b"; });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.queryByText(hash)).toBeNull();
    expect(mock.deposit).toHaveBeenCalledOnce();
    expect(mock.order).not.toHaveBeenCalled();
  });
});

it("returns from the funding sheet to the same unsubmitted trade", async () => {
  open({ path: "/trading", state: {} });
  await userEvent.type(screen.getByRole("textbox"), "30.25");
  await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
  const sheet = await screen.findByRole("dialog", { name: S.addFunds });
  expect(within(sheet).getByDisplayValue("30.25")).toBeVisible();
  fireEvent.keyDown(sheet, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("textbox")).toHaveValue("30.25");
  expect(screen.getByRole("button", { name: S.addFunds })).toBeVisible();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.order).not.toHaveBeenCalled();
});

it("carries the coin and amount through Add funds, without sending until the user acts", async () => {
  open(); expect(screen.getByRole("heading", { name: T.title })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("link", { name: new RegExp(T.inWallet) }));
  expect(screen.getByRole("combobox")).toHaveValue("local:7"); expect(screen.getByPlaceholderText("0.00")).toHaveValue("17.7");
  expect(mock.deposit).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ asset: { id: "local:7" }, amount: "17.7", account: { address: "wallet-a" } }));
});
it("preserves more precision than a JavaScript number when submitting", async () => {
  mock.funds = assets.map((asset) => ({ asset, free: 0, onChainBalance: "100000000000000000" }));
  open({ path: "/wallet/transfer", amount: "9007199254740993.000001" });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ amount: "9007199254740993.000001" }));
});
it("lets the user edit the suggested amount before signing", async () => {
  open({ path: "/wallet/transfer" }); const field = screen.getByPlaceholderText("0.00");
  await userEvent.clear(field); await userEvent.type(field, "12.25");
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ amount: "12.25" }));
});
it("waits for the exact requested asset instead of choosing the first row", () => {
  mock.funds = []; const view = open({ path: "/wallet/transfer" });
  expect(screen.getByRole("combobox")).toHaveValue(""); expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  mock.funds = [{ asset: assets[0], free: 0, onChainBalance: "100" }]; view.redraw();
  expect(screen.getByRole("combobox")).toHaveValue(""); expect(mock.deposit).not.toHaveBeenCalled();
  mock.funds = [...mock.funds, { asset: assets[1], free: 0, onChainBalance: "100" }]; view.redraw();
  expect(screen.getByRole("combobox")).toHaveValue("local:7"); expect(screen.getByPlaceholderText("0.00")).toHaveValue("17.7");
});
it("clears the amount when choosing another coin or direction", async () => {
  open({ path: "/wallet/transfer" });
  await userEvent.selectOptions(screen.getByRole("combobox"), "native"); expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
  await userEvent.type(screen.getByPlaceholderText("0.00"), "1");
  await userEvent.click(screen.getByRole("button", { name: M.toWallet }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue(""); expect(mock.withdraw).not.toHaveBeenCalled();
});
it("drops a suggestion when the wallet changes, and refuses a mismatched signing wallet", async () => {
  const view = open({ path: "/wallet/transfer" }); mock.owner = "wallet-b"; view.redraw();
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
  await userEvent.type(screen.getByPlaceholderText("0.00"), "1");
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled(); expect(mock.deposit).not.toHaveBeenCalled();
});
it("does not open the wallet when its selected entry has no address", () => {
  mock.signer = ""; open({ path: "/wallet/transfer" });
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(mock.deposit).not.toHaveBeenCalled();
});
it("does not move a native amount that would consume the quoted fee or required reserve", async () => {
  mock.funds = assets.map((asset) => ({ asset, free: 0, onChainBalance: "10" }));
  open({ path: "/wallet/transfer", asset: "native", amount: "10" });
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("9.9862"); expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
});
it("does not silently truncate an amount finer than the coin supports", () => {
  open({ path: "/wallet/transfer", amount: "0.0000001" });
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled(); expect(mock.deposit).not.toHaveBeenCalled();
});
it("locks editing and prevents duplicate submission while waiting for the wallet", async () => {
  let finish!: () => void; mock.deposit.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  open({ path: "/wallet/transfer" });
  const submit = screen.getByRole("button", { name: M.confirm }); fireEvent.click(submit); fireEvent.click(submit);
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("combobox")).toBeDisabled(); expect(screen.getByPlaceholderText("0.00")).toBeDisabled();
  await act(async () => finish());
});
it.each([
  { side: "buy", held: "12.3", typed: "30", expected: "17.7", coin: "local:7" },
  { side: "sell", held: "5", typed: "12", expected: "7", coin: "native" },
  { side: "buy", held: "0", typed: "30,25", expected: "30.25", coin: "local:7" },
])("carries the $side shortfall from the actual trade form", async ({ side, held, typed, expected, coin }) => {
  mock.funds = assets.map((asset) => ({ asset, free: Number(held), freeText: held, onChainBalance: "100" }));
  open({ path: "/trading" });
  if (side === "sell") await userEvent.click(screen.getByRole("tab", { name: S.sell }));
  await userEvent.type(screen.getByRole("textbox"), typed);
  await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
  await screen.findByRole("dialog", { name: S.addFunds });
  expect(screen.getByRole("combobox")).toHaveValue(coin); expect(screen.getByPlaceholderText("0.00")).toHaveValue(expected);
  expect(mock.deposit).not.toHaveBeenCalled(); expect(mock.order).not.toHaveBeenCalled();
});
it("does not infer a funding shortfall from unread trading balances", async () => {
  mock.funds = assets.map((asset) => ({ asset, free: NaN, onChainBalance: "100" })); open({ path: "/trading" });
  await userEvent.type(screen.getByRole("textbox"), "30");
  expect(screen.queryByRole("button", { name: S.addFunds })).not.toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
});
it("keeps the same handoff on IPFS hash routes, with no amount or wallet in the URL", async () => {
  window.history.replaceState(null, "", "/#/trading");
  const view = render(<HashRouter><Routes>
    <Route path="/trading" element={<TradeForm />} /><Route path="/wallet/deposit" element={<Deposit />} />
    <Route path="/wallet/transfer" element={<Transfer />} />
  </Routes></HashRouter>);
  try {
    await userEvent.type(screen.getByRole("textbox"), "30");
    await userEvent.click(screen.getByRole("button", { name: S.addFunds }));
    await screen.findByRole("dialog", { name: S.addFunds });
    expect(screen.getByPlaceholderText("0.00")).toHaveValue("30");
    expect(window.location.hash).toBe("#/trading");
    expect(window.location.href).not.toContain("amount="); expect(window.location.href).not.toContain("wallet-a");
    expect(mock.deposit).not.toHaveBeenCalled(); expect(mock.order).not.toHaveBeenCalled();
  } finally { view.unmount(); window.history.replaceState(null, "", "/"); }
});
it("does not carry the same-chain amount into an unrelated bridge route", () => {
  open(); const link = screen.getByRole("link", { name: new RegExp(T.anotherNetwork) });
  expect(link).toHaveAttribute("href", "/wallet/bridge");
  expect(screen.getByText(T.anotherNetworkDetail)).toBeInTheDocument();
});
it("rejects an amount saved for a different network before the form can send", () => {
  const state = fundingState({ ...context, genesisHash: "other-chain" }, "local:7", "17.7");
  open({ path: "/wallet/transfer", state });
  expect(screen.getByPlaceholderText("0.00")).toHaveValue(""); expect(screen.getByText(T.ignored)).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
});
it("keeps the amount after a refused wallet action so it can be corrected", async () => {
  mock.deposit.mockRejectedValue(new Error("user declined")); open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("17.7");
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  expect(mock.deposit).toHaveBeenCalledTimes(1);
});

it("blocks an amount just one unit above a large exact balance", () => {
  mock.funds = assets.map((asset) => ({ asset, free: 0, onChainBalance: "9007199254740993.000001" }));
  open({ path: "/wallet/transfer", amount: "9007199254740993.000002" });
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});
it("labels the full transfer amount separately and keeps its exact digits when the limit falls", async () => {
  mock.funds = assets.map(asset => ({ asset, free: 0, onChainBalance: "10.000000000001" }));
  const view = open({ path: "/wallet/transfer", asset: "native" });
  const input = screen.getByRole("textbox", { name: M.amount });
  const confirm = screen.getByRole("button", { name: M.confirm });
  Object.defineProperties(input, {
    scrollWidth: { get: () => (input as HTMLInputElement).value.length > 8 ? 300 : 120 },
    clientWidth: { value: 120 },
  });
  await userEvent.click(screen.getByRole("button", { name: M.max }));
  const review = () => view.container.querySelector("[data-entered-amount]");
  expect(review()).toHaveTextContent("9.986200000001 PDEX");
  expect(M).toHaveProperty("entered", "Amount entered");
  expect(review()?.parentElement).toHaveTextContent("Amount entered");
  expect(review()?.closest('[aria-hidden="true"]')).not.toBeNull();
  expect(input).toHaveValue("9.986200000001");
  expect(confirm).toBeEnabled();
  input.focus();
  mock.funds = assets.map(asset => ({ asset, free: 0, onChainBalance: "5" }));
  view.redraw();
  expect(input).toHaveFocus();
  expect(confirm).toBeDisabled();
  expect(review()).toHaveTextContent("9.986200000001 PDEX");
  fireEvent.change(input, { target: { value: "4.1" } });
  expect(review()).toBeNull();
  fireEvent.change(input, { target: { value: "4.100000000010" } });
  expect(review()).toHaveTextContent("4.100000000010 PDEX");
  expect(confirm).toBeEnabled();
  for (const value of ["00000000000004.", ".100000000010", "000004.100000000010"]) {
    fireEvent.change(input, { target: { value } });
    expect(review()).toHaveTextContent(value + " PDEX");
    expect(confirm).toBeEnabled();
  }
  fireEvent.change(input, { target: { value: "4..100000000010" } });
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(review()).toBeNull();
  expect(confirm).toBeDisabled();
  fireEvent.change(input, { target: { value: "1.1234567890123" } });
  expect(screen.getByText(T.precise)).toBeVisible();
  expect(review()).toBeNull();
  expect(confirm).toBeDisabled();
  expect(mock.deposit).not.toHaveBeenCalled();
  expect(mock.withdraw).not.toHaveBeenCalled();
});

it("Max preserves every native unit after the fee and reserve", async () => {
  mock.funds = assets.map((asset) => ({ asset, free: 0, onChainBalance: "10.000000000001" }));
  open({ path: "/wallet/transfer", asset: "native" });
  await userEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("9.986200000001");
});

it("explains an oversized pasted amount instead of silently disabling the button", () => {
  open({ path: "/wallet/transfer" });
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1".repeat(101) } });
  expect(screen.getByText(T.precise)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});
it("does not truncate a withdrawal finer than the coin's smallest unit", async () => {
  mock.funds = assets.map(asset => ({ asset, free: 20, freeText: "20", onChainBalance: "100" }));
  open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.toWallet }));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1.0000001" } });
  expect(screen.getByText(T.precise)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});
it("preserves and submits one movable unit with 38 decimals, keeping the minimum", async () => {
  const tiny = `0.${"0".repeat(37)}1`;
  mock.funds = [{ asset: assets[0], freeText: "0", onChainBalance: "100" },
    { asset: { ...assets[1], decimal: 38 }, freeText: tiny, onChainBalance: `0.${"0".repeat(37)}2` }];
  open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue(tiny);
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ amount: tiny }));
});

it("shows the exact maximum instead of rounding a transfer limit to the ticker's display places", () => {
  mock.funds = assets.map(asset => ({ asset, freeText: "0", onChainBalance: "10.000000000001" }));
  open({ path: "/wallet/transfer", asset: "native", amount: "10" });
  expect(screen.getByText(T.tooMuch("9.986200000001", "PDEX"))).toBeInTheDocument();
});

it.each(["waiting", "failed", "applied"])("guides the trader after a confirmed transfer when the exchange status is %s", async state => {
  mock.progress = state;
  mock.deposit.mockResolvedValue({ state: "finalized", hash: `0x${"ab".repeat(32)}`, blockHash: `0x${"cd".repeat(32)}`, ingressNonce: "41" });
  open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(await screen.findByText(P.finalized)).toBeVisible();
  expect(screen.queryByText(P.failed)).toBeNull();
  if (state === "applied") {
    expect(screen.getByText(P.applied)).toHaveTextContent(/exchange.*caught up/i);
    expect(screen.getByText(P.applied)).not.toHaveTextContent(/transfer was added|credited/i);
    expect(screen.getByText(P.reported)).toHaveTextContent(TERMS.funds);
    expect(screen.getByText(P.reported)).toHaveTextContent(/does not confirm.*balance/i);
    expect(screen.getByRole("link", { name: P.funds })).toHaveAttribute("href", WALLET.root);
    expect(screen.queryByRole("button", { name: P.check })).toBeNull();
  } else {
    const notice = screen.getByText(state === "waiting" ? P.waiting : P.checkFailed);
    expect(notice).toHaveTextContent(TERMS.history);
    expect(notice).toHaveTextContent(/do not send.*again/i);
    expect(screen.getByRole("link", { name: P.activity })).toHaveAttribute("href", historyLink(HISTORY_TAB.deposits));
    await userEvent.click(screen.getByRole("button", { name: P.check }));
    expect(mock.refresh).toHaveBeenCalledOnce();
  }
  expect(mock.deposit).toHaveBeenCalledOnce();
});

it("shows chain confirmation separately from the trading node, with read-only retry", async () => {
  const receipt = { state: "finalized", hash: `0x${"ab".repeat(32)}`, blockHash: `0x${"cd".repeat(32)}`, ingressNonce: "41" };
  mock.deposit.mockResolvedValue(receipt); const view = open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(P.finalized)).toBeInTheDocument();
  expect(screen.getByText(P.waiting)).toBeInTheDocument();
  expect(screen.queryByText(P.applied)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: P.check }));
  expect(mock.refresh).toHaveBeenCalledOnce(); expect(mock.deposit).toHaveBeenCalledOnce();
  mock.progress = "failed"; view.redraw();
  expect(screen.getByText(P.checkFailed)).toBeInTheDocument();
  expect(screen.getByText(P.finalized)).toBeInTheDocument();
  expect(screen.queryByText(P.failed)).not.toBeInTheDocument();
  mock.progress = "applied"; view.redraw();
  expect(screen.getByText(P.applied)).toBeInTheDocument();
  expect(screen.getByText(P.reported)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: P.funds })).toHaveAttribute("href", "/wallet");
});
it("shows each signing stage and discards a late result after the wallet changes", async () => {
  let finish!: (outcome: unknown) => void;
  mock.deposit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const view = open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(P.preparing)).toBeInTheDocument();
  const controls = mock.deposit.mock.calls[0][0];
  act(() => controls.onProgress("wallet")); expect(screen.getByText(P.wallet)).toBeInTheDocument();
  act(() => controls.onProgress("network")); expect(screen.getByText(P.network)).toBeInTheDocument();
  mock.owner = mock.signer = "wallet-b"; view.redraw();
  expect(controls.canSend()).toBe(false);
  await act(async () => { finish({ state: "unknown" }); });
  expect(screen.queryByText(P.unknown)).not.toBeInTheDocument();
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
});
it("keeps a definitively refused amount editable only after returning to the form", async () => {
  mock.deposit.mockResolvedValue({ state: "failed", hash: `0x${"ab".repeat(32)}` });
  open({ path: "/wallet/transfer" }); await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  const refusal = screen.getByText(P.failed);
  expect(refusal).toHaveAttribute("role", "status");
  expect(refusal).toHaveTextContent(/network refused this transfer/i);
  expect(refusal).toHaveTextContent(/network fee may still apply/i);
  expect(refusal).toHaveTextContent(/check your wallet balance in Funds and review the amount/i);
  expect(screen.getByRole("link", { name: P.funds })).toHaveAttribute("href", WALLET.root);
  expect(screen.queryByText(P.finalized)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: P.again }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("17.7");
  expect(mock.deposit).toHaveBeenCalledOnce();
});
it("does not call an uncertain send a failure or offer a resend", async () => {
  mock.deposit.mockResolvedValue({ state: "unknown", hash: `0x${"ab".repeat(32)}` });
  open({ path: "/wallet/transfer" }); await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(P.unknown)).toBeInTheDocument(); expect(screen.getByText(P.noRepeat)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: P.again })).not.toBeInTheDocument();
  expect(screen.queryByText(P.failed)).not.toBeInTheDocument();
  expect(screen.queryByText(/review the amount/i)).not.toBeInTheDocument();
  expect(mock.deposit).toHaveBeenCalledOnce();
  // An uncertain add is looked for where adds are listed, not on the first tab.
  expect(screen.getByRole("link", { name: P.activity })).toHaveAttribute("href", historyLink(HISTORY_TAB.deposits));
});
it("a withdrawal request points to collection, not an arrived balance", async () => {
  mock.funds = assets.map(asset => ({ asset, free: 20, freeText: "20", onChainBalance: "100" }));
  mock.withdraw.mockResolvedValue({ state: "requested", seq: 34 });
  const view = open({ path: "/wallet/transfer" });
  await userEvent.click(screen.getByRole("button", { name: M.toWallet }));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1" } });
  await userEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(screen.getByText(P.requested)).toBeInTheDocument(); expect(screen.getByText(P.claim)).toBeInTheDocument();
  expect(screen.getByText(P.claimFallback)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: P.again })).toBeEnabled();
  // The collect step is on the withdrawals tab, so that is where the link lands.
  expect(screen.getByRole("link", { name: P.activity })).toHaveAttribute("href", historyLink(HISTORY_TAB.withdrawals));
  mock.owner = mock.signer = "wallet-b"; view.redraw();
  expect(screen.queryByText(P.requested)).not.toBeInTheDocument();
});

/*
 * Review 2026-11-18, 3.4 U6. An unknown wallet address rendered "-" with a
 * live Copy button that copied an empty string.
 */
it("says the wallet address is not known yet, and offers nothing to copy", () => {
  // ConnectGate already stops an EMPTY address before this card renders, so
  // the shape that reaches it is a blank one. Either way: no address, no copy.
  mock.owner = "   ";
  open();
  expect(screen.getByText(T.addressUnknown)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: T.copyAddress })).toBeNull();
});
it("shows a known wallet address with its Copy button", () => {
  // Positive twin: the same query finds the button when there is an address.
  open();
  expect(screen.getByText("wallet-a")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.copyAddress })).toBeInTheDocument();
  expect(screen.queryByText(T.addressUnknown)).toBeNull();
});

it.each(["/wallet/deposit", "/wallet/transfer"])("passes the scoped trade need from %s to the bridge", async path => {
  open({ path });
  const link = path.endsWith("transfer") ? M.otherNetwork : T.anotherNetwork;
  await userEvent.click(screen.getByRole("link", { name: new RegExp(link) }));
  expect(JSON.parse(screen.getByRole("status").textContent!)).toEqual(fundingState(context, "local:7", "17.7")!.addFunds);
});

it("discards the bridge suggestion after editing the transfer", async () => {
  open({ path: "/wallet/transfer" });
  await userEvent.clear(screen.getByPlaceholderText("0.00"));
  await userEvent.click(screen.getByRole("link", { name: M.otherNetwork }));
  expect(screen.getByRole("status")).toHaveTextContent("null");
});

describe("Add funds receiving address", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("gives Copy a full touch target and describes the receiving address", () => {
    open();
    const copy = screen.getByRole("button", { name: T.copyAddress });
    expect(copy).toHaveClass("min-w-[44px]", "min-h-[44px]");
    expect(copy).toHaveAccessibleDescription("wallet-a");
  });

  it("announces keyboard copy of the exact wallet address and keeps focus", async () => {
    const user = userEvent.setup();
    open();
    const copy = screen.getByRole("button", { name: T.copyAddress });
    copy.focus();
    await user.keyboard("{Enter}");
    expect(await navigator.clipboard.readText()).toBe("wallet-a");
    expect(copy).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(T.copied);
  });

  it("gives a manual remedy on clipboard denial and clears it after retry", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("permission denied"));
    open();
    const copy = screen.getByRole("button", { name: T.copyAddress });
    await user.click(copy);
    expect(screen.getByRole("alert")).toHaveTextContent(/select.*address.*copy/i);
    expect(screen.queryByText(T.copied)).toBeNull();
    expect(copy).toHaveAccessibleDescription(/wallet-a.*select.*address.*copy/i);
    await user.click(copy);
    expect(copy).toHaveAccessibleDescription("wallet-a");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(T.copied);
    expect(await navigator.clipboard.readText()).toBe("wallet-a");
  });

  it("never reports an earlier wallet copy as the new address", async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    vi.spyOn(navigator.clipboard, "writeText").mockImplementationOnce(() =>
      new Promise<void>(resolve => { finish = resolve; }));
    const view = open({ state: {} });
    const copy = screen.getByRole("button", { name: T.copyAddress });
    await user.click(copy);
    expect(copy).toHaveAttribute("aria-busy", "true");
    expect(copy).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter}");
    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
    mock.owner = mock.signer = "wallet-b";
    view.redraw();
    await act(async () => finish());
    expect(screen.queryByText(T.copied)).toBeNull();
    expect(screen.getByRole("button", { name: T.copyAddress })).toHaveAccessibleDescription("wallet-b");
  });
});

describe("transfer reference recovery", () => {
  const hash = "0x" + "ab".repeat(32);
  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps a failed clipboard write distinct from an uncertain transfer and retries only Copy", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    mock.deposit.mockResolvedValue({ state: "unknown", hash });
    open({ path: "/wallet/transfer" });
    await user.click(screen.getByRole("button", { name: M.confirm }));
    const copy = screen.getByRole("button", { name: P.copy });
    copy.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(P.copyFailed);
    expect(copy).toHaveAccessibleDescription(expect.stringContaining(P.copyFailed));
    expect(screen.getByText(P.unknown)).toBeVisible();
    expect(screen.getByText(P.noRepeat)).toBeVisible();
    expect(screen.queryByRole("button", { name: P.again })).toBeNull();
    await user.keyboard("{Enter}");
    expect(await navigator.clipboard.readText()).toBe(hash);
    expect(screen.getByText(P.copied)).toHaveAttribute("role", "status");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(P.unknown)).toBeVisible();
    expect(mock.deposit).toHaveBeenCalledOnce();
  });

  it("identifies the exact reference when two receipts are visible", async () => {
    const user = userEvent.setup();
    const other = "0x" + "cd".repeat(32);
    render(<><TransferReference hash={hash} /><TransferReference hash={other} /></>);
    const [first, second] = screen.getAllByRole("button", { name: P.copy });
    expect(first).toHaveAccessibleDescription(hash);
    expect(second).toHaveAccessibleDescription(other);
    await user.click(second);
    expect(await navigator.clipboard.readText()).toBe(other);
    expect(screen.getAllByText(P.copied)).toHaveLength(1);
  });

  it("ignores duplicate requests and a late reply for a previous transfer reference", async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    const write = vi.spyOn(navigator.clipboard, "writeText").mockImplementationOnce(() =>
      new Promise<void>(resolve => { finish = resolve; }));
    const view = render(<TransferReference hash={hash} />);
    const copy = screen.getByRole("button", { name: P.copy });
    await user.click(copy);
    expect(copy).toHaveAttribute("aria-disabled", "true");
    expect(copy).toHaveAttribute("aria-busy", "true");
    await user.keyboard("{Enter}");
    expect(write).toHaveBeenCalledOnce();
    const other = "0x" + "cd".repeat(32);
    view.rerender(<TransferReference hash={other} />);
    await act(async () => finish());
    expect(screen.queryByText(P.copied)).toBeNull();
    expect(screen.getByRole("button", { name: P.copy })).toHaveAccessibleDescription(other);
  });
});

it.each(["add", "withdraw"])("keeps the %s confirmation named while announcing each wallet stage", async flow => {
  const user = userEvent.setup();
  const write = flow === "add" ? mock.deposit : mock.withdraw;
  let finish!: (value: unknown) => void;
  write.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  mock.funds = assets.map(asset => ({ asset, free: 20, freeText: "20", onChainBalance: "100" }));
  open({ path: "/wallet/transfer" });
  if (flow === "withdraw") {
    await user.click(screen.getByRole("button", { name: M.toWallet }));
    fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1" } });
  }
  const confirm = screen.getByRole("button", { name: M.confirm });
  expect(confirm).toBeEnabled();
  confirm.focus();
  await user.keyboard("{Enter}");
  expect(write).toHaveBeenCalledOnce();
  expect(confirm).toHaveAccessibleName(M.confirm);
  expect(confirm).toHaveAttribute("aria-busy", "true");
  expect(confirm).toHaveAccessibleDescription(P.preparing);
  const controls = write.mock.calls[0][0];
  act(() => controls.onProgress("wallet"));
  expect(confirm).toHaveAccessibleDescription(P.wallet);
  const stage = flow === "add" ? "network" : "request";
  act(() => controls.onProgress(stage));
  expect(confirm).toHaveAccessibleDescription(P[stage]);
  await user.keyboard("{Enter}");
  expect(write).toHaveBeenCalledOnce();
  await act(async () => finish({ state: "unknown" }));
  expect(screen.getByText(P.unknown)).toHaveFocus();
  expect(screen.getByText(P.noRepeat)).toBeVisible();
});

it("moves keyboard focus to the result after a transfer refusal", async () => {
  const user = userEvent.setup();
  mock.deposit.mockResolvedValueOnce({ state: "refused" });
  open({ path: "/wallet/transfer" });
  screen.getByRole("button", { name: M.confirm }).focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByText(P.refused)).toHaveFocus();
  expect(mock.deposit).toHaveBeenCalledOnce();
});

it.each(["unknown", "finalized"] as const)("follows a saved %s transfer after keyboard confirmation", async state => {
  const user = userEvent.setup();
  const hash = "0x" + "be".repeat(32);
  mock.deposit.mockImplementationOnce(async () => {
    const outcome = state === "unknown" ? { state, hash } as const : { ...fundedReceipt, state, hash } as const;
    mock.saved = { hash, outcome, units: "17700000", decimals: 6, ticker: "USDT" };
    return outcome;
  });
  open({ path: "/wallet/transfer" });
  screen.getByRole("button", { name: M.confirm }).focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByText(state === "unknown" ? R.pending : P.finalized)).toHaveFocus();
  expect(mock.deposit).toHaveBeenCalledOnce();
});

it("focuses a pre-send error and clears busy guidance after keyboard confirmation", async () => {
  mock.deposit.mockRejectedValueOnce(new Error("offline"));
  const user = userEvent.setup();
  open({ path: "/wallet/transfer" });
  const confirm = screen.getByRole("button", { name: M.confirm });
  confirm.focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByText(P.notSent)).toHaveFocus();
  expect(confirm).not.toHaveAttribute("aria-busy", "true");
  expect(confirm).not.toHaveAccessibleDescription(P.preparing);
  expect(mock.deposit).toHaveBeenCalledOnce();
});

it("leaves focus elsewhere if the user moved away during transfer confirmation", async () => {
  const user = userEvent.setup();
  let finish!: (value: unknown) => void;
  mock.deposit.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = open({ path: "/wallet/transfer" });
  screen.getByRole("button", { name: M.confirm }).focus();
  await user.keyboard("{Enter}");
  const other = document.createElement("button");
  view.container.append(other);
  other.focus();
  await act(async () => finish({ state: "unknown" }));
  expect(screen.getByText(P.unknown)).toBeVisible();
  expect(other).toHaveFocus();
});

it("does not autofocus an outcome when confirmation started without focus", async () => {
  mock.deposit.mockResolvedValueOnce({ state: "refused" });
  open({ path: "/wallet/transfer" });
  fireEvent.click(screen.getByRole("button", { name: M.confirm }));
  expect(await screen.findByText(P.refused)).not.toHaveFocus();
});

it.each(["add", "withdraw"])("directs keyboard users to a failed saved %s read", async flow => {
  mock.funds = assets.map(asset => ({ asset, free: 20, freeText: "20", onChainBalance: "100" }));
  const user = userEvent.setup();
  open({ path: "/wallet/transfer" });
  if (flow === "withdraw") {
    await user.click(screen.getByRole("button", { name: M.toWallet }));
    fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1" } });
    mock.withdraw.mockRejectedValueOnce(new Error(SEND_TO_WALLET.readFailed));
  } else {
    mock.deposit.mockImplementationOnce(async () => {
      mock.recoveryFailed = true;
      return { state: "unknown" };
    });
  }
  screen.getByRole("button", { name: M.confirm }).focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByText(flow === "add" ? R.readFailed : SEND_TO_WALLET.readFailed)).toHaveFocus();
});

it("uses the latest price when a balance read completes before the next market render", async () => {
  let finish!: (rows: unknown) => void;
  mock.readTrading.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  mock.deposit.mockResolvedValue(fundedReceipt);
  const { form, view } = await openFunding();
  await userEvent.click(form.getByRole("button", { name: M.confirm }));
  expect(await form.findByText(P.finalized)).toBeVisible();
  mock.funds = assets.map(asset => ({ asset, free: 60, freeText: "60", onChainBalance: "70" }));
  mock.progress = "applied";
  view.redraw();
  await waitFor(() => expect(mock.readTrading).toHaveBeenCalledOnce());
  mock.ask = "2";
  await act(async () => finish(mock.funds));
  const review = await screen.findByRole("dialog", { name: S.reviewBuy("PDEX") });
  expect(within(review).getByText(S.about("29.6", "USDT"))).toBeVisible();
  expect(mock.order).not.toHaveBeenCalled();
  expect(mock.deposit).toHaveBeenCalledOnce();
});
