import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: null, loading: false, failed: false }) }));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { Transfer } from "./Transfer";
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { WALLET_REMAINDER as W } from "@/copy/walletRemainder";

const mock = vi.hoisted(() => ({ deposit: vi.fn(), price: vi.fn(), connected: true,
  walletState: "ready", native: "10.000001", local: "10.000001", main: "wallet-a", sender: "wallet-a" }));
const assets = [{ id: "native", ticker: "Unit", decimal: 12 }, { id: "local:7", ticker: "VQ", decimal: 6 }];
const api = {
  runtimeVersion: { specVersion: { toString: () => "1" } },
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
  useFunds: () => ({ walletBalanceState: mock.walletState,
    balances: assets.map(asset => ({ asset, free: 5, freeText: "5", onChainBalance: asset.id === "native" ? mock.native : mock.local })) }),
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
  const view = render(tree()); return { ...view, refresh: () => view.rerender(tree()) };
};
beforeEach(() => {
  Object.assign(mock, { connected: true, walletState: "ready", native: "10.000001", local: "10.000001", main: "wallet-a", sender: "wallet-a" });
  mock.deposit.mockReset().mockResolvedValue(undefined); mock.price.mockReset().mockResolvedValue(response());
});

it("quotes the typed amount with the actual deposit encoding, without signing", async () => {
  open(); await waitFor(() => expect(mock.price).toHaveBeenCalledWith({ Local: "7" }, "10000001", "wallet-a"));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "1.000001" } });
  await waitFor(() => expect(mock.price).toHaveBeenCalledWith({ Local: "7" }, "1000001", "wallet-a"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Move to trading" })).toBeEnabled());
  expect(screen.getByText(T.feeEstimate("0.0128", "Unit"))).toBeInTheDocument();
  expect(mock.deposit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Move to trading" }));
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledWith(expect.objectContaining({ amount: "1.000001" })));
});
it("blocks while the changed amount is being priced, then uses its fee", async () => {
  let resolve!: (value: ReturnType<typeof response>) => void;
  open(); await waitFor(() => expect(mock.price).toHaveBeenCalled());
  mock.price.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  await waitFor(() => expect(screen.getByText(T.feePending)).toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Move to trading" })).toBeDisabled();
  await act(async () => resolve(response("20000000000000")));
  expect(await screen.findByText(T.feeNeeded("20", "Unit"))).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Move to trading" })).toBeDisabled();
});
it("explains a failed quote and lets the user check it again", async () => {
  mock.price.mockRejectedValue(Error("offline"));
  open(); fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  await waitFor(() => expect(screen.getByText(T.feeUnknown)).toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Move to trading" })).toBeEnabled();
  mock.price.mockResolvedValue(response());
  fireEvent.click(screen.getByRole("button", { name: T.retryFee }));
  await waitFor(() => expect(screen.getByText(T.feeEstimate("0.0128", "Unit"))).toBeInTheDocument());
});
it("does not price an on-chain deposit for a withdrawal request", async () => {
  open("to-funding");
  fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "2" } });
  expect(screen.getByRole("button", { name: "Move to funding" })).toBeEnabled();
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
it("preserves the last unit of a large local balance and shows a real zero after Max", async () => {
  mock.local = "9007199254740993.000001"; open(); type("9007199254740993");
  expect(await screen.findByText(W.about("0.000001", "VQ"))).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(await screen.findByText(W.about("0", "VQ"))).toBeInTheDocument();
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
  await waitFor(() => expect(screen.getByRole("button", { name: "Move to trading" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Move to trading" }));
  await waitFor(() => expect(mock.deposit).toHaveBeenCalledOnce());
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  mock.local = "8.000001"; view.refresh();
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
  await act(async () => finish());
  expect(screen.queryByRole("region", { name: W.title })).not.toBeInTheDocument();
});
