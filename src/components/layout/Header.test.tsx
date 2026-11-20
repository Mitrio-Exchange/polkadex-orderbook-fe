import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { Header } from "./Header";
import { SHELL } from "@/copy/shell";
import { TERMS } from "@/copy/terms";

/*
 * Story A2, sprint 2: the top bar uses docs/UX.md section 1's words. It said
 * Wallet and Activity in the bar, "Add money" on the main button, "Connect
 * Wallet" in a second casing, and Wallet in the account menu.
 */

const state = { address: "5Main" };

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: state.address } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ onLogout: vi.fn() }),
}));
// The bell has its own tests and providers.
vi.mock("@/components/common/NotificationsPanel", () => ({ NotificationsPanel: () => null }));

const open = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Header onOpenSettings={vi.fn()} onOpenMobileNav={vi.fn()} />
    </MemoryRouter>
  );

beforeEach(() => {
  state.address = "5Main";
});

describe("Header", () => {
  it("lists Markets, Trade and Funds, and neither Wallet nor Activity", () => {
    open();
    for (const name of [TERMS.markets, TERMS.trade, TERMS.funds]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("link", { name: "Wallet" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Activity" })).toBeNull();
  });

  it("offers Add funds when connected, and the account menu's items", async () => {
    open();
    expect(screen.getByRole("button", { name: TERMS.addFunds })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { expanded: false }));
    for (const name of [TERMS.thisDevice, SHELL.settings, SHELL.disconnect]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "Wallet" })).toBeNull();
  });

  it("keeps Funds active on History, which lives inside it", () => {
    // UX.md 1: History is inside Funds, so the bar must still say where you are.
    open("/wallet/activity");
    expect(screen.getByRole("link", { name: TERMS.funds })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: TERMS.markets })).not.toHaveAttribute("aria-current");
  });

  it("says Connect wallet in TERMS' casing when no wallet is connected", () => {
    state.address = "";
    open();
    expect(screen.getByRole("button", { name: TERMS.connectWallet })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Wallet" })).toBeNull();
  });
});
