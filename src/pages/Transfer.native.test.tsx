import { render as rtlRender, screen } from "@testing-library/react";
vi.mock("@orderbook/core/hooks/useDepositRecovery", () => ({ useDepositRecovery: () => ({ attempt: null, loading: false, failed: false }) }));
vi.mock("@orderbook/core/hooks/useLocalDepositLimit", () => ({ useLocalDepositLimit: () => ({
  limit: { balance: 250_000_000n, minimum: 1_000_000n, max: 249_000_000n, blocked: null }, loading: false, failed: false,
}) }));
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { Transfer } from "./Transfer";

/*
 * The venue's native token on the Transfer page: found by the venue's asset id from configuration,
 * what the funding account must keep read from the chain's ExistentialDeposit constant, and named
 * by VENUE_NATIVE_SYMBOL. On the testnet that is 10^9 units of a 12-decimal token, 0.001 Unit.
 */

let funding = { native: "10", vq: "250" };
let api: unknown;
const chainWithDeposit = { consts: { balances: { existentialDeposit: { toString: () => "1000000000" } } } };

vi.mock("@/config/venue", () => ({
  venueConfig: { ok: false, problems: [] },
  venueNative: { id: "native", symbol: "Unit", decimals: 12 },
}));

vi.mock("@orderbook/core/hooks", () => ({
  useDeposit: () => ({ mutateAsync: vi.fn(), loading: false }),
  useWithdraw: () => ({ mutateAsync: vi.fn(), loading: false }),
  useFunds: () => ({ walletBalanceState: "ready", tradingBalanceState: "ready",
    balances: [
      { asset: { id: "native", ticker: "Unit", decimal: 12 }, free: "5", freeText: "5", onChainBalance: funding.native },
      { asset: { id: "local:7", ticker: "VQ", decimal: 6 }, free: "3", freeText: "3", onChainBalance: funding.vq },
    ],
  }),
  useTransactionFee: () => ({ fee: 0.0128, feeText: "0.0128", success: true, loading: false }),
}));

vi.mock("@orderbook/core/providers/public/nativeApi", () => ({ useNativeApi: () => ({ api }) }));

vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: { getPair: () => ({ isLocked: false }) } }),
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Trade" } }),
}));

vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({
    localTradingAccounts: [{ address: "5Trade" }],
    selectedWallet: { address: "5Main" },
  }),
}));

vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

const render = () =>
  rtlRender(
    <MemoryRouter initialEntries={["/wallet/transfer?direction=to-trading"]}>
      <Transfer />
    </MemoryRouter>
  );
const amount = () => screen.getByPlaceholderText("0.00");

beforeEach(() => {
  funding = { native: "10", vq: "250" };
  api = chainWithDeposit;
});

describe("the native token on the Transfer page", () => {
  it("keeps the chain's existential deposit and the fee, and Max fills the rest", async () => {
    render();
    await userEvent.click(screen.getByRole("button", { name: "Max" }));
    // 10 less 0.001 Unit kept and 0.0128 for the fee.
    expect(amount()).toHaveValue("9.9862");
  });

  it("names what must stay by VENUE_NATIVE_SYMBOL, with the chain's figure", () => {
    // Enough for the fee, not for the fee and what must stay.
    funding.native = "0.013";
    render();
    const reason = screen.getByRole("alert").textContent ?? "";
    expect(reason).toContain("must keep 0.001 Unit to stay open");
    expect(document.body.textContent).not.toMatch(/PDEX|AKSUM/);
  });

  it("uses the local coin's limit without subtracting its fee in that coin", async () => {
    render();
    await userEvent.selectOptions(screen.getByRole("combobox"), "local:7");
    await userEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(amount()).toHaveValue("249");
  });

  it("offers no native maximum before the chain has answered", () => {
    api = undefined;
    render();
    expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  });
});
