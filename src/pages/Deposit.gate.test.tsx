import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { Deposit } from "./Deposit";

/*
 * The withdraw half of E12-S2.
 *
 * The asymmetry is the whole point of this file: `useWithdraw` throws "Please
 * unlock your account first" when the trading keypair is locked, and
 * `useDeposit` has no such throw because it signs with the extension wallet.
 * One screen, two buttons, and only one of them may ever ask for a password.
 *
 * Fixture discipline per rule 13: `assertReady()` proves the form is in the
 * state every test below assumes before any of them assume it.
 */

const depositMutate = vi.fn();
const withdrawMutate = vi.fn();

let addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
let pair: { isLocked: boolean; unlock: (p: string) => void } | undefined;

vi.mock("@orderbook/core/hooks", () => ({
  useDeposit: () => ({ mutateAsync: depositMutate, loading: false }),
  useWithdraw: () => ({ mutateAsync: withdrawMutate, loading: false }),
  useFunds: () => ({
    balances: [{ asset: { id: "PDEX", ticker: "PDEX", name: "PDEX" }, free: "10" }],
  }),
}));

vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: { getPair: () => pair } }),
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: addresses }),
}));

vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ selectedWallet: { address: "5Main" } }),
}));

// ConnectGate reads this. Without it the page renders a connect CTA and none of
// the form exists - which would fail every test below for a reason that has
// nothing to do with the gate. (See rule 13; this is the same trap.)
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));

// `Deposit` calls useLocation() to decide its initial tab, so it needs a router.
const render = (ui: React.ReactElement) =>
  rtlRender(<MemoryRouter initialEntries={["/deposit"]}>{ui}</MemoryRouter>);

beforeEach(() => {
  depositMutate.mockReset().mockResolvedValue(undefined);
  withdrawMutate.mockReset().mockResolvedValue(undefined);
  addresses = { mainAddress: "5Main", tradeAddress: "5Trade" };
  pair = { isLocked: true, unlock: vi.fn(() => { throw new Error("locked"); }) };
});

const enterAmount = async () => {
  const amount = screen.getByPlaceholderText("0.00");
  await userEvent.type(amount, "1");
};

/*
  The segmented control's tab is exactly "Withdraw"; the submit button is
  "Withdraw to wallet". Anchored so this cannot pick the wrong one - a looser
  /withdraw/i would match both and throw on the ambiguity.
*/
const switchToWithdraw = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^withdraw$/i }));
};

describe("the withdraw unlock gate", () => {
  it("the form is usable before anything else assumes it is", async () => {
    /*
      Rule 13. Eight gate tests once failed at once because a shared fixture
      left a button disabled; this turns that class of mistake into one named
      failure. Three separate things have to be true for this page to render its
      form at all - a router for useLocation, a settings provider for
      ConnectGate, and a connected main address - and any of them missing would
      otherwise surface as six confusing failures.
    */
    render(<Deposit />);
    expect(screen.getByRole("button", { name: /^withdraw$/i })).toBeInTheDocument();
    await enterAmount();
    expect(
      screen.getByRole("button", { name: /deposit to trading balance/i })
    ).toBeEnabled();
  });

  it("never asks for a password when depositing", async () => {
    /*
      THE ASYMMETRY. `pair` is locked, and it must be ignored: deposit signs
      with the extension, so a password box here would be asking for a key this
      write does not touch.
    */
    render(<Deposit />);
    await enterAmount();
    await userEvent.click(
      screen.getByRole("button", { name: /deposit to trading balance/i })
    );

    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(depositMutate).toHaveBeenCalledOnce();
  });

  it("holds a withdraw and prompts when the trading account is locked", async () => {
    render(<Deposit />);
    await switchToWithdraw();
    await enterAmount();
    await userEvent.click(screen.getByRole("button", { name: /withdraw to wallet/i }));

    expect(withdrawMutate).not.toHaveBeenCalled();
    expect(await screen.findByLabelText(/password/i)).toBeTruthy();
  });

  it("says the unlock is for withdrawing, not for something generic", async () => {
    render(<Deposit />);
    await switchToWithdraw();
    await enterAmount();
    await userEvent.click(screen.getByRole("button", { name: /withdraw to wallet/i }));

    expect(await screen.findByText(/withdraw to your wallet/i)).toBeTruthy();
  });

  it("resumes the withdraw with the amount that was on screen", async () => {
    let locked = true;
    pair = {
      get isLocked() {
        return locked;
      },
      unlock: (p: string) => {
        if (p !== "pw") throw new Error("bad");
        locked = false;
      },
    } as any;

    render(<Deposit />);
    await switchToWithdraw();
    await enterAmount();
    await userEvent.click(screen.getByRole("button", { name: /withdraw to wallet/i }));

    await userEvent.type(await screen.findByLabelText(/password/i), "pw");
    await userEvent.click(screen.getByRole("button", { name: /^unlock$/i }));

    await vi.waitFor(() => expect(withdrawMutate).toHaveBeenCalledOnce());
    // The amount is captured in the held closure. If it were re-read after the
    // unlock it could have been cleared or edited in between.
    expect(withdrawMutate).toHaveBeenCalledWith(
      expect.objectContaining({ amount: "1" })
    );
  });

  it("discards the held withdraw when the prompt is dismissed", async () => {
    render(<Deposit />);
    await switchToWithdraw();
    await enterAmount();
    await userEvent.click(screen.getByRole("button", { name: /withdraw to wallet/i }));
    await screen.findByLabelText(/password/i);

    await userEvent.click(screen.getByRole("button", { name: /not now/i }));

    expect(withdrawMutate).not.toHaveBeenCalled();
  });

  it("withdraws straight through for an extension-only account", async () => {
    // No separate trading account: the extension signs and owns its own unlock.
    addresses = { mainAddress: "5Main", tradeAddress: "" };

    render(<Deposit />);
    await switchToWithdraw();
    await enterAmount();
    await userEvent.click(screen.getByRole("button", { name: /withdraw to wallet/i }));

    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(withdrawMutate).toHaveBeenCalledOnce();
  });
});
