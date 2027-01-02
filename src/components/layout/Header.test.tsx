import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { WALLET } from "@/lib/routes/wallet";

import { Header } from "./Header";
import { SHELL } from "@/copy/shell";
import { TERMS } from "@/copy/terms";
import { trunc } from "@/lib/format";

/*
 * Story A2, sprint 2: the top bar uses docs/UX.md section 1's words. It said
 * Wallet and Activity in the bar, "Add money" on the main button, "Connect
 * Wallet" in a second casing, and Wallet in the account menu.
 */

const state = vi.hoisted(() => ({ address: "5Main", logout: vi.fn() }));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: state.address } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({
  useConnectWalletProvider: () => ({ onLogout: state.logout }),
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
  state.logout.mockClear();
});

describe("Header", () => {
  it("marks Trade when viewing a market other than the configured landing market", () => {
    open("/trading/UnitVQ?view=advanced");
    const trade = screen.getByRole("link", { name: TERMS.trade });
    expect(trade).toHaveAttribute("aria-current", "page");
    expect(trade).toHaveClass("bg-surface-2");
    expect(screen.getByRole("link", { name: TERMS.home })).not.toHaveAttribute("aria-current");
  });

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

  it("keeps the wallet marker muted beside the account name", () => {
    open();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    expect(wallet.querySelector(".rounded-full")).toHaveClass("bg-muted");
  });

  it("shows Disconnect as a regular action when opening the wallet by keyboard", async () => {
    open();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    wallet.focus();
    await userEvent.keyboard("{Enter}");
    const disconnect = screen.getByRole("button", { name: SHELL.disconnect });
    expect(disconnect).toHaveClass("text-text");
    expect(disconnect).not.toHaveClass("text-failure");
  });

  it("returns focus on Escape without disconnecting and still allows a deliberate disconnect", async () => {
    open();
    const user = userEvent.setup();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    await user.click(wallet);
    const disconnect = screen.getByRole("button", { name: SHELL.disconnect });
    disconnect.focus();
    await user.keyboard("{Escape}");
    expect(wallet).toHaveFocus();
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(state.logout).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: SHELL.disconnect }));
    expect(state.logout).toHaveBeenCalledTimes(1);
    expect(wallet).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps wallet actions named without their icons and separates device access, settings and logout", async () => {
    const user = userEvent.setup();
    const settings = vi.fn();
    function Location() {
      return <output>{useLocation().pathname}</output>;
    }
    render(
      <MemoryRouter initialEntries={["/markets"]}>
        <Header onOpenSettings={settings} onOpenMobileNav={vi.fn()} />
        <Location />
      </MemoryRouter>
    );
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    wallet.focus();
    await user.keyboard("{Enter}");
    for (const name of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      await user.tab();
      const action = screen.getByRole("button", { name });
      expect(action).toHaveFocus();
      expect.soft(action.querySelector("svg")?.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(action).toHaveTextContent(name);
    }
    expect(state.logout).not.toHaveBeenCalled();
    expect(settings).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("/markets");
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: SHELL.settings })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(settings).toHaveBeenCalledTimes(1);
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("status")).toHaveTextContent("/markets");
    await user.click(wallet);
    await user.click(screen.getByRole("button", { name: SHELL.thisDevice }));
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("status")).toHaveTextContent(WALLET.accounts);
    expect(settings).toHaveBeenCalledTimes(1);
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("closes as Tab leaves without pulling focus back to the wallet", async () => {
    open();
    const user = userEvent.setup();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    await user.click(wallet);
    screen.getByRole("button", { name: SHELL.disconnect }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: SHELL.openMenu })).toHaveFocus();
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("discloses a named group of wallet buttons for normal Tab navigation", async () => {
    open();
    const user = userEvent.setup();
    const name = SHELL.wallet(trunc(state.address));
    const wallet = screen.getByRole("button", { name, expanded: false });
    wallet.focus();
    await user.keyboard(" ");
    expect(wallet).toHaveFocus();
    expect(wallet).toHaveAttribute("aria-expanded", "true");
    expect(wallet).not.toHaveAttribute("aria-haspopup");
    const actions = screen.getByRole("group", { name });
    expect(actions.id).not.toBe("");
    expect(wallet).toHaveAttribute("aria-controls", actions.id);
    for (const label of [SHELL.thisDevice, SHELL.settings, SHELL.disconnect]) {
      await user.tab();
      const action = screen.getByRole("button", { name: label });
      expect(actions).toContainElement(action);
      expect(action).toHaveFocus();
    }
    await user.keyboard("{Escape}");
    expect(wallet).toHaveFocus();
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(wallet).not.toHaveAttribute("aria-controls");
    expect(actions).not.toBeInTheDocument();
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("returns focus when the backdrop dismisses wallet actions without activating one", async () => {
    const settings = vi.fn();
    render(<MemoryRouter><Header onOpenSettings={settings} onOpenMobileNav={vi.fn()} /></MemoryRouter>);
    const user = userEvent.setup();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    await user.click(wallet);
    await user.tab();
    expect(screen.getByRole("button", { name: SHELL.thisDevice })).toHaveFocus();
    await user.click(wallet.nextElementSibling!);
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(wallet).toHaveFocus();
    expect(screen.queryByRole("button", { name: SHELL.disconnect })).toBeNull();
    expect(settings).not.toHaveBeenCalled();
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("fits a phone when connected: the wallet button is named by its address, and Add funds waits for desktop width", () => {
    // Review of #42: at 390px the connected header was wider than the screen. The address text
    // is hidden on a phone, so the button's name carries it, and the drawer's Funds leads to Add funds.
    state.address = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
    open();
    const wallet = screen.getByRole("button", { name: SHELL.wallet(trunc(state.address)) });
    expect(wallet).not.toHaveAttribute("aria-haspopup");
    expect(wallet).toHaveAttribute("aria-expanded", "false");
    expect(wallet).not.toHaveAttribute("aria-controls");
    expect(screen.getByText(trunc(state.address))).toHaveClass("hidden", "sm:inline");
    expect(screen.getByRole("button", { name: TERMS.addFunds }).parentElement).toHaveClass("hidden", "lg:inline-flex");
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
    expect(screen.getByRole("button", { name: TERMS.connectWallet })).toHaveClass("primary-action", "min-h-[44px]");
    expect(screen.queryByRole("button", { name: "Connect Wallet" })).toBeNull();
  });
});

it("keeps a full-size header action before and after connecting without triggering logout", async () => {
  state.address = "";
  const signedOut = open();
  const connect = screen.getByRole("button", { name: TERMS.connectWallet });
  expect.soft(connect).toHaveClass("min-h-[44px]", "header-action");
  expect(connect).toHaveClass("primary-action");
  signedOut.unmount();

  state.address = "5Main";
  open();
  const add = screen.getByRole("button", { name: TERMS.addFunds });
  expect.soft(add).toHaveClass("min-h-[44px]", "header-action");
  expect(add).not.toHaveClass("primary-action");
  const wallet = screen.getByRole("button", { name: SHELL.wallet(state.address) });
  await userEvent.click(wallet);
  const actions = screen.getByRole("group", { name: SHELL.wallet(state.address) });
  expect.soft(actions).toHaveClass("overflow-y-auto");
  await userEvent.tab();
  expect(screen.getByRole("button", { name: SHELL.thisDevice })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(wallet).toHaveFocus();
  expect(state.logout).not.toHaveBeenCalled();
});

it("updates the wallet scroll directions without focusing or activating an action", async () => {
  const user = userEvent.setup();
  open();
  const wallet = screen.getByRole("button", { name: SHELL.wallet(state.address) });
  await user.click(wallet);
  const panel = screen.getByRole("group", { name: SHELL.wallet(state.address) });
  const directions = () => Array.from(panel.querySelectorAll<HTMLElement>("[data-wallet-more]"), cue => {
    expect(cue.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(cue.closest("button, a, [tabindex]")).toBeNull();
    return cue.dataset.walletMore;
  });
  let height = 100;
  Object.defineProperties(panel, {
    clientHeight: { get: () => height },
    scrollHeight: { value: 300 },
  });
  fireEvent.resize(window);
  expect.soft(directions()).toEqual(["down"]);
  panel.scrollTop = 80;
  fireEvent.scroll(panel);
  expect.soft(directions()).toEqual(["up", "down"]);
  panel.scrollTop = 199.75;
  fireEvent.scroll(panel);
  expect.soft(directions()).toEqual(["up"]);
  height = 300;
  panel.scrollTop = 0;
  fireEvent.resize(window);
  expect(directions()).toEqual([]);
  expect(wallet).toHaveFocus();
  await user.keyboard("{Escape}");
  await user.click(wallet);
  expect(screen.getByRole("group", { name: SHELL.wallet(state.address) }).querySelector("[data-wallet-more]")).toBeNull();
  expect(state.logout).not.toHaveBeenCalled();
});
