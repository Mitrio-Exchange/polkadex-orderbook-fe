import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { Transfer } from "./Transfer";

/*
 * The unlock gate, moved from Deposit to Transfer along with the operation it
 * guards.
 *
 * The asymmetry is the point and it survived the rename: funding -> trading is
 * signed by the extension and can never be locked; trading -> funding signs
 * with the local trading key and can. One screen, two directions, and only one
 * of them may ever ask for a password.
 */

const depositMutate = vi.fn();
const withdrawMutate = vi.fn();

let addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
let pair: { isLocked: boolean; unlock: (p: string) => void } | undefined;

vi.mock("@orderbook/core/hooks", () => ({
  useDeposit: () => ({ mutateAsync: depositMutate, loading: false }),
  useWithdraw: () => ({ mutateAsync: withdrawMutate, loading: false }),
  useFunds: () => ({
    balances: [
      { asset: { id: "PDEX", ticker: "PDEX" }, free: "50", onChainBalance: "100" },
    ],
  }),
}));

vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: { getPair: () => pair } }),
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: addresses }),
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

const render = (path: string) =>
  rtlRender(
    <MemoryRouter initialEntries={[path]}>
      <Transfer />
    </MemoryRouter>
  );

beforeEach(() => {
  depositMutate.mockReset().mockResolvedValue(undefined);
  withdrawMutate.mockReset().mockResolvedValue(undefined);
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("locked"); }) };
});

const typeAmount = async (v: string) =>
  userEvent.type(screen.getByPlaceholderText("0.00"), v);

describe("transfer", () => {
  it("the form is usable before anything else assumes it is", async () => {
    // Rule 13. Router, settings provider and a connected address all have to be
    // right before any of the tests below mean anything.
    render("/wallet/transfer?direction=to-trading");
    expect(screen.getByRole("button", { name: /move to trading/i })).toBeInTheDocument();
  });

  it("never asks for a password moving funding to trading", async () => {
    /*
      That leg is signed by the extension. `pair` is locked on purpose and must
      be ignored - it belongs to a key this direction does not touch.
    */
    render("/wallet/transfer?direction=to-trading");
    await typeAmount("1");
    await userEvent.click(screen.getByRole("button", { name: /move to trading/i }));

    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(depositMutate).toHaveBeenCalledOnce();
  });

  it("holds the other direction when the trading key is locked", async () => {
    render("/wallet/transfer?direction=to-funding");
    await typeAmount("1");
    await userEvent.click(screen.getByRole("button", { name: /move to funding/i }));

    expect(withdrawMutate).not.toHaveBeenCalled();
    expect(await screen.findByLabelText(/password/i)).toBeTruthy();
  });

  it("says both directions stay on Polkadex", async () => {
    // The sentence that stops someone reading this as an exit - which is what
    // the direction used to be called.
    render("/wallet/transfer?direction=to-funding");
    expect(screen.getByText(/stay on Polkadex/i)).toBeTruthy();
  });

  it("limits each direction by the balance it spends", async () => {
    // Trading holds 50, funding holds 100. 80 is fine one way and too much the
    // other.
    render("/wallet/transfer?direction=to-funding");
    await typeAmount("80");
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("opens in the direction the link asked for", async () => {
    render("/wallet/transfer?direction=to-funding");
    expect(screen.getByRole("button", { name: /move to funding/i })).toBeInTheDocument();
  });
});
