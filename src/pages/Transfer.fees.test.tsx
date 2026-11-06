import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: null, loading: false, failed: false }) }));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { Transfer } from "./Transfer";
import { ADD_FUNDS as T } from "@/copy/addFunds";

const mock = vi.hoisted(() => ({ deposit: vi.fn(), price: vi.fn(), connected: true }));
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
  useFunds: () => ({ balances: assets.map(asset => ({ asset, free: 5, freeText: "5", onChainBalance: "10.000001" })) }),
}));
vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api, connected: mock.connected }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "wallet-a", tradeAddress: "key" } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({ selectedWallet: { address: "wallet-a" }, localTradingAccounts: [{ address: "key" }] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
const response = (fee = "12800000000") => ({ partialFee: { toString: () => fee } });
const open = (direction = "to-trading") => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <MemoryRouter initialEntries={[`/wallet/transfer?asset=local:7&direction=${direction}`]}><Transfer /></MemoryRouter>
</QueryClientProvider>);
beforeEach(() => { mock.connected = true; mock.deposit.mockReset().mockResolvedValue(undefined); mock.price.mockReset().mockResolvedValue(response()); });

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
});
