import userEvent from "@testing-library/user-event";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: null, loading: false, failed: false }) }));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { Transfer } from "./Transfer";
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { WALLET_REMAINDER as W } from "@/copy/walletRemainder";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { textUnits } from "@orderbook/core/utils/orderbookService/venue/units";

const mock = vi.hoisted(() => ({ deposit: vi.fn(), price: vi.fn(), connected: true,
  read: vi.fn(), minimum: 1n, assetStatus: "Live", accountStatus: "Liquid", runtime: "1",
  walletState: "ready", tradingState: "ready", native: "10.000001", local: "10.000001", main: "wallet-a", sender: "wallet-a" }));
const assets = [{ id: "native", ticker: "Unit", decimal: 12 }, { id: "local:7", ticker: "VQ", decimal: 6 }];
const api = {
  genesisHash: { toHex: () => "0xchain" },
  runtimeVersion: { specVersion: { toString: () => mock.runtime } },
  rpc: { chain: { getFinalizedHead: () => mock.read() } },
  at: async () => ({ query: { assets: {
    asset: async () => ({ isSome: true, unwrap: () => ({ status: { toString: () => mock.assetStatus }, minBalance: { toBigInt: () => mock.minimum }, supply: { toBigInt: () => (1n << 128n) - 1n } }) }),
    account: async () => ({ isSome: true, unwrap: () => ({ status: { toString: () => mock.accountStatus }, balance: { toBigInt: () => textUnits(mock.local, 6)! } }) }),
  } } }),
  consts: { balances: { existentialDeposit: { toString: () => "1000000000" } } },
  tx: { venueSettlement: { deposit: (asset: unknown, units: string) => ({
    toHex: () => JSON.stringify([asset, units]), // Identical call bytes iff identical arguments.
    paymentInfo: (sender: string) => mock.price(asset, units, sender),
    hash: { toString: () => "0xhash" }, meta: { toHuman: () => ({ name: "deposit", docs: [] }) },
  }) } },
};
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "0xchain", rpcUrl: "wss://fixture.invalid", venueId: 0, pallet: "VenueSettlement", nativeDecimals: 12 } }, venueNative: { id: "native", symbol: "Unit", decimals: 12 } }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ loadedAsset: (id: string) => assets.find(a => a.id === id) }) }));
vi.mock("@orderbook/core/hooks", async () => ({
  useTransactionFee: (await import("../core/hooks/useTransactionFee")).useTransactionFee,
  useDeposit: () => ({ mutateAsync: mock.deposit, loading: false }),
  useWithdraw: () => ({ mutateAsync: vi.fn(), loading: false }),
  useFunds: () => ({ walletBalanceState: mock.walletState, tradingBalanceState: mock.tradingState,
    balances: assets.map(asset => ({ asset, free: 5, freeText: "5", walletTotalText: asset.id === "native" ? "100" : mock.local, onChainBalance: asset.id === "native" ? mock.native : mock.local })) }),
}));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api, connected: mock.connected }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main, tradeAddress: "key" } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({ selectedWallet: { address: mock.sender }, localTradingAccounts: [{ address: "key" }] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
const response = (fee = "12800000000") => ({ partialFee: { toString: () => fee } });
const open = (direction = "to-trading", asset = "local:7") => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/wallet/transfer?asset=${asset}&direction=${direction}`]}><Transfer /></MemoryRouter>
  </QueryClientProvider>;
  const view = render(tree()); return { ...view, client, refresh: () => view.rerender(tree()) };
};
beforeEach(() => {
  Object.assign(mock, { connected: true, walletState: "ready", tradingState: "ready", native: "10.000001", local: "10.000001", main: "wallet-a", sender: "wallet-a" });
  Object.assign(mock, { minimum: 1n, assetStatus: "Live", accountStatus: "Liquid", runtime: "1" });
  mock.read.mockReset().mockResolvedValue("0xfinal");
  mock.deposit.mockReset().mockResolvedValue(undefined); mock.price.mockReset().mockResolvedValue(response());
});

it("quotes the typed amount with the actual deposit encoding, without signing", async () => {
  open(); await waitFor(() => expect(mock.price).toHaveBeenCalledWith({ Local: "7" }, "10000000", "wallet-a"));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1.000001" } });
  await waitFor(() => expect(mock.price).toHaveBeenCalledWith({ Local: "7" }, "1000001", "wallet-a"));
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  expect(screen.getByText(T.feeEstimate("0.0128", "Unit"))).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: M.confirm }));
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ amount: "1.000001" })));
});
it("blocks while the changed amount is being priced, then uses its fee", async () => {
  let resolve!: (value: ReturnType<typeof response>) => void;
  open(); await waitFor(() => expect(mock.price).toHaveBeenCalled());
  mock.price.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  await waitFor(() => expect(screen.getByText(T.feePending)).toBeInTheDocument());
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  await act(async () => resolve(response("20000000000000")));
  expect(await screen.findByText(T.feeNeeded("20", "Unit"))).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});
it("explains a failed quote and lets the user check it again", async () => {
  mock.price.mockRejectedValue(Error("offline"));
  open(); fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  await waitFor(() => expect(screen.getByText(T.feeUnknown)).toBeInTheDocument());
  expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
  mock.price.mockResolvedValue(response());
  fireEvent.click(screen.getByRole("button", { name: T.retryFee }));
  await waitFor(() => expect(screen.getByText(T.feeEstimate("0.0128", "Unit"))).toBeInTheDocument());
});
it("does not price an on-chain deposit for a withdrawal request", async () => {
  open("to-funding");
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
  expect(mock.price).not.toHaveBeenCalled();
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});

const type = (value: string) => fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value } });
it("shows separate selected-coin and fee-coin remainders before sending", async () => {
  open(); expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  type("1.000001");
  const panel = await screen.findByRole("region", { name: W.title });
  expect(within(panel).getByText(W.about("9", "VQ"))).toBeInTheDocument();
  expect(await within(panel).findByText(W.about("9.987201", "Unit"))).toBeInTheDocument();
  expect(within(panel).getByText(W.estimate)).toBeInTheDocument();
  expect(within(panel).getByText(W.locked("Unit"))).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
  type("bad"); expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});
it("subtracts the native fee once and shows the reserve still in the wallet after Max", async () => {
  open("to-trading", "native"); type("1.000001");
  expect(await screen.findByText(W.about("8.9872", "Unit"))).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: W.title })).getAllByRole("definition")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(await screen.findByText(W.about("0.001", "Unit"))).toBeInTheDocument();
});
it("labels the native Add balance as unlocked when most of the wallet is locked", async () => {
  open("to-trading", "native");
  expect(await screen.findByText("Unlocked in wallet: 10.000001 Unit")).toBeVisible();
});
it("explains the unlocked limit on an Add below the wallet total", async () => {
  open("to-trading", "native");
  type("80");
  expect(await screen.findByText("You have 10.000001 for this move.")).toBeVisible();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
});

it("keeps locked wallet holdings out of the native Add Max amount", async () => {
  open("to-trading", "native");
  await waitFor(() => expect(screen.getByRole("button", { name: "Max" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("9.986201");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("preserves the last unit of a large local balance after Max", async () => {
  mock.local = "9007199254740993.000001"; open(); type("9007199254740993");
  expect(await screen.findByText(W.about("0.000001", "VQ"))).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(await screen.findByText(W.about("0.000001", "VQ"))).toBeInTheDocument();
});
it("never reuses the full-balance quote while the entered amount is being priced", async () => {
  open(); await waitFor(() => expect(mock.price).toHaveBeenCalled());
  let resolve!: (value: ReturnType<typeof response>) => void;
  mock.price.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  type("2"); await screen.findByText(T.feePending);
  const panel = screen.getByRole("region", { name: W.title });
  expect(within(panel).getByText(W.about("8.000001", "VQ"))).toBeInTheDocument();
  expect(within(panel).getByText(W.unknown)).toBeInTheDocument();
  expect(within(panel).queryByText(W.about("9.987201", "Unit"))).not.toBeInTheDocument();
  await act(async () => resolve(response("100000000000")));
  expect(await within(panel).findByText(W.about("9.900001", "Unit"))).toBeInTheDocument();
});
it("keeps unknown fees and failed wallet reads distinct from measured zero", async () => {
  mock.price.mockRejectedValue(Error("offline"));
  const view = open(); type("2"); await screen.findByText(T.feeUnknown);
  const panel = screen.getByRole("region", { name: W.title });
  expect(within(panel).getByText(W.about("8.000001", "VQ"))).toBeInTheDocument();
  expect(within(panel).getAllByText(W.unknown)).toHaveLength(1);
  mock.walletState = "failed"; view.refresh();
  expect(within(panel).getByText(W.failed)).toBeInTheDocument();
  expect(within(panel).getAllByText(W.unknown)).toHaveLength(2);
  expect(within(panel).queryByText(W.about("8.000001", "VQ"))).not.toBeInTheDocument();
  mock.walletState = "loading"; view.refresh(); expect(within(panel).getByText(W.loading)).toBeInTheDocument();
});
it("clears the preview on coin or wallet changes and hides it for a known over-limit amount", async () => {
  const view = open(); type("2"); await screen.findByText(W.about("9.987201", "Unit"));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "native" } });
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  type("2"); await screen.findByText(W.about("7.987201", "Unit"));
  type("11"); expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  type("2"); await screen.findByText(W.about("7.987201", "Unit"));
  mock.sender = "wallet-b"; view.refresh();
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  mock.main = "wallet-b"; view.refresh();
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("");
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});

it("stops projecting once a transfer starts, so a new balance cannot subtract the transfer twice", async () => {
  let finish!: () => void;
  mock.deposit.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  const view = open(); type("2"); await screen.findByText(W.about("8.000001", "VQ"));
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: M.confirm }));
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledOnce());
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  mock.local = "8.000001"; view.refresh();
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  await act(async () => finish());
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});

it("keeps a local coin's minimum, prices its movable amount, and rejects one unit over", async () => {
  mock.minimum = 1_000_000n; open();
  await waitFor(() => expect(screen.getByRole("button", { name: "Max" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("9.000001");
  expect(screen.getByText(L.keep("1", "VQ"))).toBeInTheDocument();
  expect(await screen.findByText(W.about("1", "VQ"))).toBeInTheDocument();
  expect(mock.price).toHaveBeenCalledWith({ Local: "7" }, "9000001", "wallet-a");
  type("9.000002");
  expect(screen.getByText(L.tooMuch("9.000001", "VQ"))).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});
it.each([["Frozen", "Liquid", "assetFrozen"], ["Live", "Frozen", "accountFrozen"], ["Live", "Blocked", "accountFrozen"], ["Destroying", "Liquid", "inactive"]] as const)(
  "names %s / %s restrictions before any wallet prompt", async (assetStatus, accountStatus, reason) => {
    Object.assign(mock, { assetStatus, accountStatus }); open(); type("1");
    expect(await screen.findByText(L[reason])).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
    expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
    expect(mock.deposit).not.toHaveBeenCalled();
  });
it("blocks pending or failed limits, then recovers through a read-only retry", async () => {
  let reject!: (reason: Error) => void;
  mock.read.mockImplementationOnce(() => new Promise((_, no) => { reject = no; }));
  open(); type("1");
  expect(await screen.findByText(L.checking)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  await act(async () => reject(Error("offline")));
  expect(await screen.findByText(L.failed)).toBeInTheDocument();
  expect(screen.queryByText(T.noCoins)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: L.retry }));
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  expect(mock.deposit).not.toHaveBeenCalled();
});
it("discards cached limits on a failed refresh and reads again after runtime changes", async () => {
  const view = open(); type("1");
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  mock.read.mockRejectedValueOnce(Error("offline"));
  await act(() => view.client.invalidateQueries({ queryKey: ["localDepositLimit"] }));
  expect(await screen.findByText(L.failed)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  mock.runtime = "2"; mock.accountStatus = "Frozen"; view.refresh();
  expect(await screen.findByText(L.accountFrozen)).toBeInTheDocument();
});
it("distinguishes zero coins and the coin minimum, and leaves withdrawals available", async () => {
  mock.local = "0"; const view = open(); type("1");
  expect(await screen.findByText(T.noCoins)).toBeInTheDocument();
  mock.local = "0.000001";
  await act(() => view.client.invalidateQueries({ queryKey: ["localDepositLimit"] }));
  expect(await screen.findByText(L.keep("0.000001", "VQ"))).toBeInTheDocument();
  expect(screen.queryByText(T.noCoins)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: M.confirm })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: M.toWallet })); type("1");
  expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled();
  expect(screen.queryByText(L.keep("0.000001", "VQ"))).not.toBeInTheDocument();
});

it.each(["loading", "failed", "stale"])("disables Send Max while the cached exchange balance is %s", async state => {
  const view = open("to-funding", "local:7");
  const max = screen.getByRole("button", { name: "Max" });
  expect(max).toBeEnabled();
  mock.tradingState = state; view.refresh();
  expect(max).toBeDisabled();
  expect(screen.getByText(T.balanceUnknown)).toBeVisible();
  expect(mock.price).not.toHaveBeenCalled();
});

it.each(["native", "local:7"])("disables Add Max when the wallet fee balance is stale for %s", async asset => {
  const view = open("to-trading", asset);
  const max = screen.getByRole("button", { name: "Max" });
  await waitFor(() => expect(max).toBeEnabled());
  mock.walletState = "failed"; view.refresh();
  expect(max).toBeDisabled();
});

it("holds local Add Max when the fee coin amount is unknown despite a successful wallet read", async () => {
  const view = open();
  const max = screen.getByRole("button", { name: "Max" });
  await waitFor(() => expect(max).toBeEnabled());
  mock.native = ""; view.refresh();
  expect(max).toBeDisabled();
});

it("explains an aging wallet read and withholds Add Max and the wallet remainder", async () => {
  const view = open();
  type("2");
  const panel = await screen.findByRole("region", { name: W.title });
  expect(await within(panel).findByText(W.about("9.987201", "Unit"))).toBeVisible();
  mock.walletState = "stale";
  view.refresh();
  expect(within(panel).getByText("Your wallet balance is out of date.")).toBeVisible();
  expect(within(panel).getAllByText(W.unknown)).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
});

it.each(["fee", "limit"])("describes the failed %s check and provides a full retry target", async kind => {
  if (kind === "fee") mock.price.mockRejectedValue(new Error("offline"));
  else mock.read.mockRejectedValue(new Error("offline"));
  open();
  type("2");
  const retry = await screen.findByRole("button", { name: kind === "fee" ? T.retryFee : L.retry });
  expect(retry).toHaveAccessibleDescription(kind === "fee" ? T.feeUnknown : L.failed);
  expect(retry).toHaveClass("min-h-[44px]");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it.each(["fee", "limit"])("returns keyboard focus to the amount after a successful %s retry", async kind => {
  const user = userEvent.setup();
  if (kind === "fee") mock.price.mockRejectedValue(new Error("offline"));
  else mock.read.mockRejectedValue(new Error("offline"));
  open();
  type("2");
  const retry = await screen.findByRole("button", { name: kind === "fee" ? T.retryFee : L.retry });
  mock.price.mockResolvedValue(response());
  mock.read.mockResolvedValue("0xfinal");
  retry.focus();
  await user.keyboard("{Enter}");
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  await waitFor(() => expect(screen.getByRole("button", { name: M.confirm })).toBeEnabled());
  expect(screen.getByPlaceholderText("0.00")).toHaveFocus();
  expect(screen.getByPlaceholderText("0.00")).toHaveValue("2");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it.each(["fee", "limit"])("does not reopen the amount keyboard after a pointer %s retry", async kind => {
  const user = userEvent.setup();
  if (kind === "fee") mock.price.mockRejectedValue(new Error("offline"));
  else mock.read.mockRejectedValue(new Error("offline"));
  open();
  type("2");
  const retry = await screen.findByRole("button", { name: kind === "fee" ? T.retryFee : L.retry });
  mock.price.mockResolvedValue(response());
  mock.read.mockResolvedValue("0xfinal");
  await user.click(retry);
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  expect(screen.getByPlaceholderText("0.00")).not.toHaveFocus();
  expect(mock.deposit).not.toHaveBeenCalled();
});

it.each(["native", "local:7"])("retries the %s Max fee before any amount is entered", async asset => {
  const user = userEvent.setup();
  mock.price.mockRejectedValue(new Error("offline"));
  open("to-trading", asset);
  await waitFor(() => expect(mock.price).toHaveBeenCalled());
  await screen.findByText(T.feeUnknown);
  const max = screen.getByRole("button", { name: "Max" });
  if (asset === "native") expect(max).toBeDisabled();
  const retry = screen.getByRole("button", { name: T.retryFee });
  expect(retry).toHaveAccessibleDescription(T.feeUnknown);
  mock.price.mockClear().mockResolvedValue(response());
  retry.focus();
  await user.keyboard("{Enter}");
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  expect(mock.price).toHaveBeenCalledTimes(1);
  const amount = screen.getByPlaceholderText("0.00");
  expect(amount).toHaveFocus();
  expect(amount).toHaveValue("");
  expect(max).toBeEnabled();
  await user.click(max);
  expect(amount).toHaveValue(asset === "native" ? "9.986201" : "10");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("offers no fee retry without a connected quote source", async () => {
  mock.connected = false;
  open("to-trading", "native");
  type("2");
  expect(await screen.findByText(T.feeUnknown)).toBeVisible();
  expect(screen.queryByRole("button", { name: T.retryFee })).not.toBeInTheDocument();
  expect(mock.price).not.toHaveBeenCalled();
});

it("retries only the displayed typed fee when Max already has a valid estimate", async () => {
  open("to-trading", "native");
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  mock.price.mockRejectedValueOnce(Error("offline"));
  type("2");
  const retry = await screen.findByRole("button", { name: T.retryFee });
  mock.price.mockClear();
  fireEvent.click(retry);
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  expect(mock.price).toHaveBeenCalledTimes(1);
  expect(mock.price).toHaveBeenCalledWith(expect.anything(), "2000000000000", "wallet-a");
  expect(mock.deposit).not.toHaveBeenCalled();
});

it("restores Max alongside the typed fee if both reads failed", async () => {
  mock.price.mockRejectedValue(Error("offline"));
  open("to-trading", "native");
  await screen.findByRole("button", { name: T.retryFee });
  type("2");
  await waitFor(() => expect(mock.price).toHaveBeenCalledTimes(2));
  const retry = await screen.findByRole("button", { name: T.retryFee });
  mock.price.mockResolvedValue(response());
  fireEvent.click(retry);
  await screen.findByText(T.feeEstimate("0.0128", "Unit"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Max" })).toBeEnabled());
  expect(mock.deposit).not.toHaveBeenCalled();
});
