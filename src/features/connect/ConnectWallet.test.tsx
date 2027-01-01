import { WALLET_NAMES } from "@/config/walletDownloads";
import { KeyWalletMismatch, KeyCheckUnavailable } from "@/lib/account/importedKey";
import { FUNDS } from "@/copy/funds";
import { TERMS } from "@/copy/terms";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, MemoryRouter, useLocation } from "react-router-dom";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { defaultConfig } from "@orderbook/core/config";
import { TRADE } from "@/lib/routes/wallet";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { KEY_LOCK } from "@/copy/keyLock";
import { SetupRetry } from "@/lib/account/setupOutcome";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";

const { provider, setup, estimate, refresh, wallet, access, limits, store, ACCOUNT } = vi.hoisted(() => ({
  ACCOUNT: { address: "main", name: "My wallet", source: "talisman" },
  /*
    The provider's key list depends on the SELECTED wallet, as the real one's
    does (it filters by selectedWallet). With keysByWallet set, a selection
    re-renders and changes the list; the static list hid review finding 1.
  */
  store: {
    version: 0, listeners: new Set<() => void>(), keysByWallet: null as null | Record<string, string[]>,
    subscribe(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener); },
    bump() { this.version += 1; this.listeners.forEach((l) => l()); },
  },
  wallet: { accounts: [] as { address: string; name: string; source: string }[], status: { talisman: "installed" } as Record<string, string>, connect: vi.fn(async (_id: string) => true), register: vi.fn() },
  provider: {
    selectedWallet: undefined as undefined | { address: string; name: string; source: string },
    selectedExtension: { id: "talisman" }, onSelectExtension: vi.fn(), onSelectWallet: vi.fn(),
    onRegisterTradeAccount: vi.fn(async () => undefined), localTradingAccounts: [] as { address: string; meta: object }[],
    proxiesAccounts: [] as string[], proxiesSuccess: true, onSelectTradingAccount: vi.fn(),
    onExportTradeAccount: vi.fn(), onImportFromMnemonic: vi.fn(async () => undefined),
  },
  setup: { isError: false, error: null as unknown, refetch: vi.fn(), data: undefined as unknown },
  estimate: vi.fn(async () => "1000"),
  refresh: vi.fn(),
  access: { data: undefined as unknown, isError: false, refetch: vi.fn() },
  limits: { value: { state: "checking" } as unknown, calls: [] as unknown[], stored: undefined as unknown },
}));
vi.mock("@aksumite/react-providers", () => ({
  // The new key, in this browser and open, as setup leaves it. The lock panel looks it up.
  useUserAccounts: () => ({ wallet: { getPair: (address: string) => ({ address, meta: {}, isLocked: false, unlock: vi.fn() }),
    _keyring: { _store: { get: (_key: string, take: (json: unknown) => void) => take(limits.stored) } } } }),
  useExtensions: () => ({ extensionsStatus: wallet.status, setExtensionStatus: wallet.register }),
  useExtensionAccounts: () => ({ extensionAccounts: wallet.accounts, connectExtensionAccounts: wallet.connect }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", async () => {
  const React = await import("react");
  return {
    useConnectWalletProvider: () => {
      React.useSyncExternalStore((l) => store.subscribe(l), () => store.version);
      const keys = store.keysByWallet ? (store.keysByWallet[provider.selectedWallet?.address ?? ""] ?? []) : provider.proxiesAccounts;
      return { ...provider, proxiesAccounts: keys };
    },
  };
});
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ connectExtension: true, onToogleConnectExtension: vi.fn() }) }));
vi.mock("@orderbook/core/helpers", () => ({ getAddressFromMnemonic: () => "proxy" }));
vi.mock("@polkadot/util-crypto", () => ({ mnemonicGenerate: () => "test phrase only" }));
vi.mock("@orderbook/core/hooks/useDeviceSetup", () => ({ useDeviceSetup: () => setup, estimateDeviceSetup: estimate, refreshDeviceSetupFacts: refresh }));
vi.mock("@orderbook/core/hooks/useDeviceAccess", () => ({ useDeviceAccess: () => access }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({ useOrderbookService: () => ({ assets: [] }) }));
// Account bytes are compared in the node environment (importedKey.test.ts); jsdom's typed arrays defeat the decoder.
vi.mock("@/lib/account/importedKey", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/account/importedKey")>(),
  importedKeyLimits: (input: unknown) => { limits.calls.push(input); return limits.value; } }));
/*
  Account bytes cannot be decoded under jsdom (see above), so sameAddress is a
  stand-in here that treats letter case as spelling: enough to show that a
  caller compares through it rather than with ===. sameAddress.test.ts tests
  the real byte comparison in node.
*/
vi.mock("@/lib/account/sameAddress", () => ({
  sameAddress: (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase(),
}));
vi.mock("@/config/venue", () => ({ venueNative: { symbol: "PDEX", decimals: 12 }, venueConfig: { ok: true, config: { sponsoredRegistration: true } } }));
import { ConnectWallet } from "./ConnectWallet";

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.clearAllMocks();
  wallet.accounts = [ACCOUNT];
  provider.selectedExtension = { id: "talisman" };
  wallet.status = { talisman: "installed" };
  wallet.connect.mockReset().mockResolvedValue(true);
  provider.onRegisterTradeAccount.mockReset().mockImplementation(async () => {
    // The provider stores the new key in this browser as part of setup.
    provider.localTradingAccounts = [{ address: "proxy", meta: {} }];
  });
  provider.localTradingAccounts = [];
  provider.proxiesAccounts = [];
  provider.selectedWallet = ACCOUNT;
  store.keysByWallet = null;
  provider.proxiesSuccess = true;
  provider.onImportFromMnemonic.mockReset().mockResolvedValue(undefined);
  access.data = undefined; access.isError = false;
  limits.value = { state: "checking" }; limits.calls = []; limits.stored = undefined;
  setup.refetch.mockImplementation(async () => ({ isError: false, data: setup.data }));
  refresh.mockImplementation(async () => (setup.data as { facts: unknown }).facts);
  Object.defineProperty(window, "injectedWeb3", { value: { talisman: { enable: vi.fn() } }, configurable: true });
  setup.isError = false;
  setup.error = null;
  setup.data = {
    facts: { block: 1000, dailyWindow: 7200, blockTimeMs: 12000, registered: false, sponsorEligible: true, deposit: "15" },
    markets: [
      // Named as the configured landing market, so a connect from "/" or "/wallet" finds its coin.
      { id: "native-local:7", name: defaultConfig.landingPageMarket, baseAsset: { id: "native", decimal: 12, ticker: "PDEX" }, quoteAsset: { id: "local:7", decimal: 6, ticker: "USDT" } },
      { id: "local:2-local:7", name: "DOT/USDT", baseAsset: { id: "local:2", decimal: 10, ticker: "DOT" }, quoteAsset: { id: "local:7", decimal: 6, ticker: "USDT" } },
      { id: "native-local:8", name: "PDEX/USDC", baseAsset: { id: "native", decimal: 12, ticker: "PDEX" }, quoteAsset: { id: "local:8", decimal: 6, ticker: "USDC" } },
    ],
    pending: null,
  };
});

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

const USDT_MARKETS = ["native_local:7", "local:2_local:7"];

// A first visit: wallet, then account, then the one review screen. No key chooser.
const reachSetup = async (from = "/") => {
  render(<MemoryRouter initialEntries={[from]}><ConnectWallet /><Where /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
  expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
};

describe("connecting through a reviewed device setup", () => {
  it("gives the chooser a heading and room for Close without starting wallet access", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const dialog = screen.getByRole("dialog", { name: C.title });
    const close = within(dialog).getByRole("button", { name: "Close" });
    const title = document.getElementById(dialog.getAttribute("aria-labelledby")!)!;
    expect.soft(within(dialog).queryByRole("heading", { name: C.title, level: 2 })).toBeVisible();
    expect.soft(title.parentElement).toHaveClass("flex-wrap-reverse");
    expect.soft(close).toHaveClass("shrink-0");
    expect(title.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    close.focus();
    await user.tab({ shift: true });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.tab();
    expect(close).toHaveFocus();
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(provider.onSelectExtension).not.toHaveBeenCalled();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("names the wallet list destination separately from the address choice", async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const extension = screen.getByRole("button", { name: /Talisman/ });
    expect(extension).toHaveTextContent(C.detected);
    await userEvent.click(extension);
    const heading = await screen.findByRole("heading", { name: /choose an address/i });
    expect(heading).toHaveTextContent(C.chooseAddress);
    const back = screen.getByRole("button", { name: /back to wallets/i });
    expect(back).toHaveTextContent(C.backToWallets);
    await userEvent.click(back);
    expect(screen.getByRole("button", { name: /Talisman/ })).toHaveFocus();
    expect(provider.onSelectWallet).not.toHaveBeenCalled();
  });

  it.each(["", "   "])("names an unnamed wallet address without account jargon (%j)", async name => {
    wallet.accounts = [{ ...ACCOUNT, name }];
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    const address = await screen.findByRole("button", { name: /wallet address/i });
    expect(address).toHaveTextContent(C.walletAddress);
    expect(address).not.toHaveTextContent(/account/i);
    await userEvent.click(address);
    expect(provider.onSelectWallet).toHaveBeenCalledWith(wallet.accounts[0]);
  });

  it("moves keyboard focus into the wallet list and restores the extension on Back", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const extension = screen.getByRole("button", { name: /Talisman/ });
    expect.soft(extension.querySelector("svg")).toHaveClass("text-muted");
    expect.soft(extension).toHaveClass("trade-focus");
    expect.soft(screen.getByRole("button", { name: S.advanced })).toHaveClass("text-text", "underline", "trade-focus");
    extension.focus();
    await user.keyboard("{Enter}");
    const account = await screen.findByRole("button", { name: /My wallet/ });
    expect(account).toHaveFocus();
    expect.soft(account.firstElementChild).toHaveClass("bg-muted");
    expect.soft(account).toHaveClass("trade-focus");
    await user.tab({ shift: true });
    const back = screen.getByRole("button", { name: C.backToWallets });
    expect(back).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("button", { name: /Talisman/ })).toHaveFocus();
    expect(provider.onSelectWallet).not.toHaveBeenCalled();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
    expect(wallet.connect).toHaveBeenCalledOnce();
  });

  it("preserves focus on Close during a delayed wallet reply", async () => {
    let finish!: (allowed: boolean) => void;
    wallet.connect.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    await act(async () => finish(true));
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeVisible();
    expect(close).toHaveFocus();
  });

  it("returns focus to a refused wallet without another request", async () => {
    wallet.connect.mockResolvedValueOnce(false);
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.walletRefused);
    expect(screen.getByRole("button", { name: /Talisman/ })).toHaveFocus();
    expect(wallet.connect).toHaveBeenCalledOnce();
  });

  it("returns focus to the chosen address after a failed switch without starting setup", async () => {
    provider.onSelectWallet.mockRejectedValueOnce(new Error("private wallet detail"));
    wallet.accounts = [ACCOUNT, { ...ACCOUNT, name: "Second", address: "other" }];
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    const other = await screen.findByRole("button", { name: /Second/ });
    await userEvent.click(other);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(C.selectionFailed);
    expect(alert).not.toHaveTextContent("private wallet detail");
    expect(other).toHaveFocus();
    expect(other).toBeEnabled();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("prevents a second wallet selection while the provider is switching addresses", async () => {
    let finish!: () => void;
    provider.onSelectWallet.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    wallet.accounts = [ACCOUNT, { ...ACCOUNT, name: "Second", address: "other" }];
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    const first = await screen.findByRole("button", { name: /My wallet/ });
    await userEvent.click(first);
    expect(first).toBeDisabled();
    const other = screen.getByRole("button", { name: /Second/ });
    expect(other).toBeDisabled();
    expect(screen.getByRole("button", { name: C.backToWallets })).toBeDisabled();
    await userEvent.click(other);
    expect(provider.onSelectWallet).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect(await screen.findByRole("region", { name: S.title })).toBeVisible();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("gives the wallet chooser Back action a full touch target", async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(await screen.findByRole("button", { name: C.backToWallets })).toHaveClass("min-h-[44px]", "min-w-[44px]");
  });

  it("opens a first visit on the one review screen and registers the limits it shows", async () => {
    await reachSetup();
    expect(await screen.findByText(S.markets("USDT"))).toBeInTheDocument();
    expect(screen.queryByText(S.chooseIntro)).not.toBeInTheDocument();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({
      selectedWallet: provider.selectedWallet, mnemonic: "test phrase only",
      deviceApproval: { mode: "sponsored", scope: { markets: USDT_MARKETS, max_order_notional: "1000000000", daily_notional: "5000000000", expires_at: 649000 } },
    }));
    expect(await screen.findByText(T.done)).toBeInTheDocument();
    // Offered, never asked for: the person can start trading without it (decision K1).
    expect(screen.getByRole("button", { name: KEY_LOCK.title })).toBeVisible();
    expect(screen.getByRole("button", { name: S.startTrading })).toBeEnabled();
  });

  it("sets up for the coin of the market the user came from", async () => {
    await reachSetup(`${TRADE.trading("PDEXUSDC")}?view=simple`);
    expect(await screen.findByText(S.markets("USDC"))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({
      deviceApproval: expect.objectContaining({ scope: expect.objectContaining({ markets: ["native_local:8"] }) }),
    }));
  });

  it("says the coin is not known when the user came from a market not listed, and asks nothing", async () => {
    await reachSetup(TRADE.trading("NOPE"));
    expect(await screen.findByRole("alert")).toHaveTextContent(S.unknownQuote);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
  });

  /*
    Action and prompt count for a first-time setup (sprint 4 exit: about 3
    actions and 1 wallet prompt). Counted from the open connect sheet: choose
    the wallet, choose the account, confirm. The wallet is asked once to allow
    the site on a fresh browser (venue PR #40) and once for setup; sponsored
    setup confirms one message, direct setup sends one batched transaction
    (two only where the runtime has no batch call).
  */
  it.each([["sponsored", true], ["direct", false]] as const)(
    "takes three actions and one setup request in the wallet (%s)", async (mode, sponsored) => {
      setup.data = { ...(setup.data as { facts: object }), facts: { ...(setup.data as { facts: object }).facts, sponsorEligible: sponsored } };
      const user = userEvent.setup();
      const clicks = vi.fn();
      render(<MemoryRouter><div onClickCapture={clicks}><ConnectWallet /></div></MemoryRouter>);
      await user.click(screen.getByRole("button", { name: /Talisman/ }));
      await user.click(await screen.findByRole("button", { name: /My wallet/ }));
      await user.click(await screen.findByRole("button", { name: S.confirm }));
      expect(await screen.findByText(T.done)).toBeInTheDocument();
      expect(clicks).toHaveBeenCalledTimes(3);
      expect(wallet.connect).toHaveBeenCalledTimes(1);
      expect(provider.onRegisterTradeAccount).toHaveBeenCalledTimes(1);
      expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({
        deviceApproval: expect.objectContaining({ mode }),
      }));
    });

  it("names the device key destination and preserves stored key names", async () => {
    provider.proxiesAccounts = ["key-here", "other"];
    provider.localTradingAccounts = [
      { address: "key-here", meta: { name: "  " } },
      { address: "other", meta: { name: "Family laptop" } },
    ];
    await reachSetup();
    expect(await screen.findByRole("button", { name: /device key/i })).toHaveTextContent(S.deviceKey);
    expect(screen.getByRole("button", { name: /Family laptop/ })).toBeEnabled();
    const back = screen.getByRole("button", { name: /back to addresses/i });
    expect(back).toHaveTextContent(C.backToAddresses);
    await userEvent.click(back);
    expect(screen.getByRole("heading", { name: C.chooseAddress })).toBeVisible();
  });

  it("uses a checked device key name on first setup", async () => {
    await reachSetup();
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({ name: S.deviceKey }));
    expect(S.deviceKey).toMatch(/device key/i);
  });

  it("points to the backup file destination from the unavailable key", async () => {
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    const key = screen.getByRole("button", { description: /backup file/i });
    expect.soft(key.querySelector("svg")).toHaveClass("text-muted");
    expect.soft(key).toHaveClass("trade-focus");
    expect(key).toBeDisabled();
    expect(key).toHaveTextContent(TERMS.funds);
    expect(key).toHaveTextContent(FUNDS.device);
    expect(provider.onSelectTradingAccount).not.toHaveBeenCalled();
  });

  it("distinguishes same-name device keys with matching address ends before keyboard selection", async () => {
    provider.proxiesAccounts = ["A", "B"].map(letter => "5GrwvaEF" + letter.repeat(32) + "LkJkutQY");
    provider.localTradingAccounts = provider.proxiesAccounts.map(address => ({
      address, meta: { name: "Laptop" },
    }));
    await reachSetup();
    const rows = await screen.findAllByRole("button", { name: /Laptop/ });
    expect(rows).toHaveLength(2);
    for (const [index, row] of rows.entries()) {
      const address = provider.proxiesAccounts[index];
      expect(row).toHaveTextContent(address);
      expect(row).toHaveAccessibleName("Laptop");
      expect(row).toHaveAccessibleDescription(address);
    }
    expect(rows[0]).toHaveFocus();
    await userEvent.keyboard("{Tab}{Enter}");
    expect(provider.onSelectTradingAccount).toHaveBeenCalledOnce();
    expect(provider.onSelectTradingAccount).toHaveBeenCalledWith(provider.localTradingAccounts[1]);
  });

  it("describes an unavailable device key with its full address and recovery guidance", async () => {
    const address = "5GrwvaEF" + "C".repeat(32) + "LkJkutQY";
    provider.proxiesAccounts = [address];
    await reachSetup();
    const key = screen.getByText(S.keyElsewhere).closest("button")!;
    expect(key).toBeDisabled();
    expect(key).toHaveAccessibleDescription(address + " " + S.keyElsewhere);
    expect(key).toHaveTextContent(address);
    expect(provider.onSelectTradingAccount).not.toHaveBeenCalled();
  });

  it("describes an unregistered key separately from its stored name", async () => {
    provider.proxiesAccounts = ["other"];
    provider.localTradingAccounts = [{ address: "local", meta: { name: "Kitchen" } }];
    await reachSetup();
    const key = screen.getByRole("button", { name: /Kitchen/ });
    expect(key).toBeDisabled();
    expect(key).toHaveAccessibleName("Kitchen");
    expect(key).toHaveAccessibleDescription("local " + S.keyNotReady);
  });

  it("shows the beginning of a tall device key on keyboard focus and allows wrapping", async () => {
    provider.proxiesAccounts = ["first", "second"];
    provider.localTradingAccounts = provider.proxiesAccounts.map(address => ({
      address, meta: { name: address.repeat(45) },
    }));
    await reachSetup();
    const second = screen.getByRole("button", { name: /second/ });
    const scroll = vi.fn();
    Object.defineProperties(second, {
      offsetHeight: { value: window.innerHeight + 100 },
      scrollIntoView: { value: scroll },
    });
    await userEvent.keyboard("{Tab}");
    expect(second).toHaveFocus();
    expect(scroll).toHaveBeenCalledWith({ block: "start", inline: "nearest" });
    expect(second).toHaveClass("min-h-[44px]", "min-w-0", "[overflow-wrap:anywhere]");
  });

  it("moves device key focus past unavailable keys and selects with Enter", async () => {
    provider.proxiesAccounts = ["key-elsewhere", "key-here"];
    provider.localTradingAccounts = [{ address: "key-here", meta: { name: "Laptop" } }];
    await reachSetup();
    expect(await screen.findByRole("button", { name: /Laptop/ })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(provider.onSelectTradingAccount).toHaveBeenCalledWith(provider.localTradingAccounts[0]);
    expect(provider.onSelectTradingAccount).toHaveBeenCalledOnce();
  });

  it("offers device key recovery focus when no local key can trade", async () => {
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    expect(await screen.findByRole("button", { name: C.restoreOtherKey })).toHaveFocus();
    expect(screen.getByRole("button", { name: C.restoreOtherKey })).toHaveClass("text-text", "underline", "trade-focus");
    expect(provider.onSelectTradingAccount).not.toHaveBeenCalled();
  });

  it("gives device key recovery and setup full touch targets", async () => {
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    for (const name of [C.restoreOtherKey, T.start]) {
      expect(await screen.findByRole("button", { name })).toHaveClass("min-h-[44px]");
    }
  });

  it("returns device key focus to the chosen address even when it is second", async () => {
    wallet.accounts = [{ ...ACCOUNT, address: "first", name: "First" }, ACCOUNT];
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    await userEvent.click(await screen.findByRole("button", { name: /back to addresses/i }));
    expect(await screen.findByRole("button", { name: /My wallet/ })).toHaveFocus();
    expect(provider.onSelectTradingAccount).not.toHaveBeenCalled();
  });

  it("returns device key focus to setup after backing out of review", async () => {
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    await userEvent.click(screen.getByRole("button", { name: T.start }));
    await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
    await userEvent.click(await screen.findByRole("button", { name: T.back }));
    expect(await screen.findByRole("button", { name: T.start })).toHaveFocus();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("keeps device key focus on Back when the key list is unknown", async () => {
    provider.proxiesSuccess = false;
    await reachSetup();
    expect(await screen.findByRole("button", { name: /back to addresses/i })).toHaveFocus();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("keeps the key chooser when a key here can trade", async () => {
    provider.proxiesAccounts = ["key-here"];
    provider.localTradingAccounts = [{ address: "key-here", meta: { name: "Laptop" } }];
    await reachSetup();
    expect(screen.getByText(S.chooseIntro)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    // The chooser's own setup button opens the same one review screen.
    await userEvent.click(screen.getByRole("button", { name: T.start }));
    expect(await screen.findByRole("button", { name: S.confirm })).toBeEnabled();
  });

  it("keeps the key chooser when a key was set up in another browser", async () => {
    provider.proxiesAccounts = ["key-elsewhere"];
    await reachSetup();
    expect(screen.getByText(S.chooseIntro)).toBeInTheDocument();
  });

  /*
    Review of sprint 4 (high): the choice was decided with the key list of the
    render before the click, which the provider filters by the selected wallet.
    On a first visit no wallet was selected, so a wallet with keys looked new.
  */
  // The provider's selection lands after onSelectWallet returns, as a state update in another provider can.
  const selectLater = async (a: typeof ACCOUNT) => {
    setTimeout(() => { provider.selectedWallet = a; store.bump(); }, 20);
  };

  it("decides from the chosen wallet's own keys once the provider has selected it", async () => {
    provider.selectedWallet = undefined;
    store.keysByWallet = { main: ["key-elsewhere"] };
    provider.onSelectWallet.mockImplementation(selectLater);
    await reachSetup();
    expect(await screen.findByText(S.chooseIntro)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
  });

  it("does not use another wallet's keys when switching to a wallet with none", async () => {
    // Positive twin: the same selection-dependent list opens the review for a wallet with no keys.
    provider.selectedWallet = { ...ACCOUNT, address: "previous" };
    store.keysByWallet = { previous: ["old-key"], main: [] };
    provider.onSelectWallet.mockImplementation(selectLater);
    await reachSetup();
    expect(await screen.findByRole("button", { name: S.confirm })).toBeEnabled();
    expect(screen.queryByText(S.chooseIntro)).not.toBeInTheDocument();
  });

  it("keeps the key chooser while the wallet's key list is not known", async () => {
    provider.proxiesSuccess = false;
    await reachSetup();
    expect(screen.getByText(S.chooseIntro)).toBeInTheDocument();
  });

  it("resumes a saved setup with its original key and scope and no new wallet request", async () => {
    const approval = { mode: "direct", scope: { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 }, checkOnly: true };
    setup.data = { ...(setup.data as object), pending: { proxy: "old-proxy", approval } };
    await reachSetup();
    expect(screen.getByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({ mnemonic: "", resumeProxy: "old-proxy", deviceApproval: approval }));
  });

  it("never falls back to an unrelated market for saved limits", async () => {
    const approval = { mode: "direct", scope: { markets: ["local:9_local:7", "local:4_local:7"],
      max_order_notional: "100", daily_notional: "500", expires_at: 9000 }, checkOnly: true };
    setup.data = { ...(setup.data as object), pending: { proxy: "old-proxy", approval } };
    await reachSetup();
    expect(screen.getByRole("alert")).toHaveTextContent(T.pendingPair);
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("checks the original scope when only a later reviewed market is still listed", async () => {
    const approval = { mode: "direct", scope: { markets: ["local:9_local:7", "local:2_local:7"],
      max_order_notional: "100", daily_notional: "500", expires_at: 9000 }, checkOnly: true };
    setup.data = { ...(setup.data as object), pending: { proxy: "old-proxy", approval } };
    await reachSetup();
    expect(screen.getByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.getByText(S.perTrade("0.0001", "USDT"))).toBeVisible();
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({
      mnemonic: "", resumeProxy: "old-proxy", deviceApproval: approval,
    }));
  });

  it("distinguishes an unreadable saved setup from network failure before signing", async () => {
    setup.isError = true;
    setup.error = { kind: "config", reason: "setup_unreadable", message: "internal detail" };
    await reachSetup();
    const alert = screen.getByRole("alert");
    expect(alert).not.toHaveTextContent(T.loadFailed);
    expect(alert).toHaveTextContent(T.savedUnreadable);
    expect(alert).not.toHaveTextContent("internal detail");
    expect(screen.queryByRole("button", { name: S.confirm })).toBeNull();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it.each([null, "offline"])("keeps failed setup reads distinct from no pairs and prevents signing (%j)", async error => {
    setup.error = error;
    setup.isError = true;
    await reachSetup();
    expect(screen.getByRole("alert")).toHaveTextContent(T.loadFailed);
    expect(screen.queryByText(T.noMarkets)).not.toBeInTheDocument();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  });

  it("drops the saved check-only key only after a proved failure and a fresh review", async () => {
    const approval = { mode: "direct", scope: { markets: ["native_local:7"], max_order_notional: "1000000000", daily_notional: "5000000000", expires_at: 9000 }, checkOnly: true };
    setup.data = { ...(setup.data as object), pending: { proxy: "old-proxy", approval } };
    provider.onRegisterTradeAccount.mockRejectedValueOnce(new SetupRetry("too_many_keys"));
    await reachSetup(); await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(await screen.findByRole("button", { name: T.review })).toBeEnabled();
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(estimate).toHaveBeenCalledWith(expect.objectContaining({ proxy: "proxy" }));
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      resumeProxy: undefined, mnemonic: "test phrase only", deviceApproval: expect.objectContaining({ mode: "direct" }),
    }));
    expect(provider.onRegisterTradeAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      deviceApproval: { mode: "direct", scope: expect.any(Object) },
    }));
  });

  it("preserves typed limits when refreshing the direct setup costs fails", async () => {
    await reachSetup();
    await userEvent.click(await screen.findByRole("button", { name: S.changeLimits }));
    await userEvent.click(screen.getByRole("radio", { name: T.direct }));
    const input = screen.getByLabelText(/Most per trade/);
    await userEvent.clear(input); await userEvent.type(input, "12.5");
    refresh.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.feeFailed);
    expect(input).toHaveValue("12.5"); expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(await screen.findByRole("button", { name: S.confirm })).toBeEnabled();
  });

  /*
    Review 2026-11-18, 3.1 C5. finish() always went to the landing market, so a
    user who connected from another market lost it and the amount they typed.
  */
  const finishSetup = async (from: string) => {
    await reachSetup(from);
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    await userEvent.click(await screen.findByRole("button", { name: S.startTrading }));
  };

  it("returns to the market the user started from, query and all", async () => {
    const from = `${TRADE.trading("DOTUSDT")}?view=simple`;
    await finishSetup(from);
    expect(screen.getByTestId("where")).toHaveTextContent(from);
  });

  it("stays on any other page the user started from", async () => {
    await finishSetup("/wallet");
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/wallet$/);
  });

  it("goes to the landing market only from a page that is not a place", async () => {
    // Positive twin: finish() does navigate when there is nowhere to stay.
    await finishSetup("/");
    expect(screen.getByTestId("where")).toHaveTextContent(TRADE.trading(defaultConfig.landingPageMarket));
  });

  it("points backup files at a place that exists, and never at Google Drive", async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: S.advanced }));
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
    expect(screen.getByText(C.backupFile)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Google Drive|account menu/);
  });
});

/*
  Review 2026-11-18, 3.2 S3: the done screen showed twelve words in clear text
  with a copy button. It now offers the encrypted backup file instead.
*/
/*
  Every value held in React state under a rendered tree: each fiber's hook list
  and class state, looked into one level (a state that is an object or array).
  Used to show the phrase is not KEPT, which no rendered text can show: a probe
  that stopped clearing it survived all 29 tests (review of sprint 4).
*/
const heldState = (container: HTMLElement): unknown[] => {
  const rootKey = Object.keys(container).find((k) => k.startsWith("__reactContainer$"));
  const values: unknown[] = [];
  const look = (v: unknown) => {
    values.push(v);
    if (v && typeof v === "object") values.push(...Object.values(v as object));
  };
  const visit = (fiber: { memoizedState?: unknown; child?: unknown; sibling?: unknown; tag?: number } | null | undefined) => {
    for (let f = fiber; f; f = f.sibling as typeof f) {
      let hook = f.memoizedState as { memoizedState?: unknown; next?: unknown } | null | undefined;
      if (f.tag === 0 || f.tag === 11 || f.tag === 15) {
        for (; hook && typeof hook === "object" && "next" in hook; hook = hook.next as typeof hook) look(hook.memoizedState);
      } else look(f.memoizedState);
      visit(f.child as typeof f);
    }
  };
  // The container keeps the first root fiber; the tree on screen is its FiberRoot's current one.
  const root = (container as unknown as Record<string, { stateNode?: { current?: { child?: unknown } } }>)[rootKey!];
  visit(root?.stateNode?.current?.child as never);
  return values;
};

describe("the done screen", () => {
  const done = async () => {
    await reachSetup();
    await userEvent.click(await screen.findByRole("button", { name: S.confirm }));
    expect(await screen.findByText(T.done)).toBeInTheDocument();
  };

  it("never shows the recovery phrase, and says plainly what losing this browser's data means", async () => {
    await done();
    expect(document.body.textContent).not.toContain("test phrase only");
    expect(screen.getByText(S.lost)).toBeInTheDocument();
    expect(screen.getByText(S.fundsStay)).toBeInTheDocument();
  });

  it("keeps the recovery phrase in no component state once the key is stored", async () => {
    const { container } = render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
    await screen.findByRole("button", { name: S.confirm });
    // Positive twin: while the review is open the phrase is held (it is the key being set up).
    expect(heldState(container)).toContain("test phrase only");
    await userEvent.click(screen.getByRole("button", { name: S.confirm }));
    expect(await screen.findByText(T.done)).toBeInTheDocument();
    expect(heldState(container)).not.toContain("test phrase only");
  });

  it("uses the same backup download action and asks the user to check downloads", async () => {
    await done();
    await userEvent.click(screen.getByRole("button", { name: S.backupTitle }));
    expect(screen.getByRole("button", { name: "Download backup" })).toHaveTextContent(R.downloadBackup);
    expect(R.backupStarted).toMatch(/check.*download/i);
  });

  it("saves an encrypted backup file of the new key with the file password typed twice", async () => {
    await done();
    await userEvent.click(screen.getByRole("button", { name: S.backupTitle }));
    await userEvent.type(screen.getByLabelText(R.backupPassword), "correct horse battery");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: S.download }));
    expect(provider.onExportTradeAccount).toHaveBeenCalledWith({
      account: provider.localTradingAccounts[0], password: "", backupPassword: "correct horse battery",
    });
    expect(within(screen.getByRole("region", { name: S.backupTitle })).getByRole("status")).toHaveTextContent(R.backupStarted);
  });

  it("refuses a short or mismatched file password and saves nothing", async () => {
    await done();
    await userEvent.click(screen.getByRole("button", { name: S.backupTitle }));
    await userEvent.type(screen.getByLabelText(R.backupPassword), "short");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "short");
    await userEvent.click(screen.getByRole("button", { name: S.download }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupPasswordHelp);
    expect(provider.onExportTradeAccount).not.toHaveBeenCalled();
  });

  it("finds the new key in this browser by account, not by how its address is spelled", async () => {
    // Review of sprint 4 (low): the done screen compared addresses as strings.
    provider.onRegisterTradeAccount.mockImplementationOnce(async () => {
      provider.localTradingAccounts = [{ address: "PROXY", meta: {} }];
    });
    await done();
    expect(screen.getByRole("button", { name: S.backupTitle })).toBeInTheDocument();
    expect(screen.queryByText(S.backupMissing)).not.toBeInTheDocument();
  });

  it("says there is nothing to save when the new key is not in this browser", async () => {
    provider.onRegisterTradeAccount.mockResolvedValueOnce(undefined);
    await done();
    expect(screen.getByText(S.backupMissing)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.backupTitle })).not.toBeInTheDocument();
  });
});

/*
  Review 2026-11-18, 3.2 S6: a key added from its words may have older or wider
  limits. They are shown from the chain before it is stored, or the user agrees
  in so many words that they are not known.
*/
describe("adding a key from its secret words", () => {
  // The wallet and account come first, so the key's limits can be read for that wallet.
  const reachImport = async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: S.advanced }));
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
  };
  const openImport = async () => {
    await reachImport();
    await userEvent.type(screen.getByLabelText(S.phrase), "one two three four five six seven eight nine ten eleven twelve");
    await userEvent.click(screen.getByRole("button", { name: S.checkKey }));
  };
  const scope = { markets: ["native_local:7"], perOrder: "1000000000", rolling: "5000000000", expiresAt: "649000" };

  it("names the recovery destination and returns to the chosen address", async () => {
    await reachImport();
    const back = screen.getByRole("button", { name: C.backToAddresses });
    await userEvent.click(back);
    expect(screen.getByRole("button", { name: /My wallet/ })).toHaveFocus();
    expect(screen.queryByLabelText(S.phrase)).toBeNull();
    expect(provider.onImportFromMnemonic).not.toHaveBeenCalled();
  });

  it("names the exact backup destination during recovery", async () => {
    await reachImport();
    const help = screen.getByText(C.backupFile);
    expect(help).toHaveTextContent(TERMS.funds);
    expect(help).toHaveTextContent(FUNDS.device);
  });

  it("says before it happens that adding a locked key again removes its lock", async () => {
    limits.stored = { encoding: { type: ["scrypt", "xsalsa20-poly1305"] }, meta: {} };
    await openImport();
    expect(screen.getByText(S.dropsLock)).toBeVisible();
  });
  it.each([["is not here yet", undefined], ["has no lock", { encoding: { type: ["none"] }, meta: {} }]])("says nothing about a lock when the key %s", async (_name, stored) => {
    limits.stored = stored;
    await openImport();
    expect(screen.queryByText(S.dropsLock)).toBeNull();
  });

  it("offers a recovery retry without claiming the checked words failed", async () => {
    provider.onImportFromMnemonic.mockRejectedValueOnce(new Error("local store unavailable"));
    limits.value = { state: "unlimited" };
    await openImport();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    const message = await screen.findByRole("alert");
    expect(message).toHaveTextContent(S.addFailed);
    expect(message).not.toHaveTextContent(/words|local store unavailable/i);
    expect(message).toHaveTextContent(/try again|retry/i);
    expect(message).toHaveTextContent(FUNDS.device);
    expect(message).toHaveTextContent(/could not confirm/i);
    expect(provider.onImportFromMnemonic).toHaveBeenCalledOnce();
  });

  it("directs recovery to the matching wallet when the key is not linked", async () => {
    provider.onImportFromMnemonic.mockRejectedValueOnce(new KeyWalletMismatch());
    limits.value = { state: "unknown", why: "not_linked" };
    await openImport();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/choose.*wallet/i);
    expect(alert).toHaveTextContent(S.wrongWallet);
    expect(provider.onImportFromMnemonic).toHaveBeenCalledOnce();
  });

  it("explains a failed recovery check before storage and allows an explicit retry", async () => {
    provider.onImportFromMnemonic.mockRejectedValueOnce(new KeyCheckUnavailable());
    limits.value = { state: "unlimited" };
    await openImport();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(S.checkUnavailable);
    expect(alert).toHaveTextContent(/try again/i);
    expect(provider.onImportFromMnemonic).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    expect(provider.onImportFromMnemonic).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts key recovery at the instructions before tabbing to the words", async () => {
    await reachImport();
    expect(screen.getByRole("heading", { name: S.importTitle })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText(S.phrase)).toHaveFocus();
    expect(screen.getByRole("button", { name: S.checkKey })).toHaveClass("min-h-[44px]");
  });

  it("returns key recovery focus to invalid words and clears the error on edit", async () => {
    await reachImport();
    const field = screen.getByLabelText(S.phrase);
    await userEvent.type(field, "one two");
    await userEvent.click(screen.getByRole("button", { name: S.checkKey }));
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(S.shortPhrase);
    expect(field).toHaveAttribute("aria-invalid", "true");
    await userEvent.keyboard(" three");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid", "true");
    expect(limits.calls).toHaveLength(0);
  });

  it.each(["unknown", "unlimited"] as const)("gives key recovery consent keyboard focus and touch space for %s limits", async state => {
    limits.value = state === "unknown" ? { state, why: "read_failed" } : { state };
    await openImport();
    const consent = screen.getByRole("checkbox");
    const use = screen.getByRole("button", { name: S.useKey });
    expect(consent).toHaveFocus();
    expect(consent.closest("label")).toHaveClass("min-h-[44px]");
    expect(use).toHaveClass("min-h-[44px]");
    expect(use).toBeDisabled();
    await userEvent.keyboard(" ");
    await userEvent.tab();
    expect(use).toHaveFocus();
    expect(use).toBeEnabled();
    expect(provider.onImportFromMnemonic).not.toHaveBeenCalled();
  });

  it("reads the key recovery warning and requires fresh consent if limits change", async () => {
    limits.value = { state: "unknown", why: "read_failed" };
    await openImport();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: S.useKey })).toBeEnabled();
    limits.value = { state: "unlimited" };
    act(() => store.bump());
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(S.unlimited);
    expect(screen.getByRole("button", { name: S.useKey })).toBeDisabled();
    expect(provider.onImportFromMnemonic).not.toHaveBeenCalled();
  });

  it("moves key recovery focus from checking to known limits before use", async () => {
    await openImport();
    expect(screen.getByRole("status")).toHaveFocus();
    limits.value = { state: "known", scope };
    access.data = { main: "main", block: "1000", maxProxies: 3, dailyWindow: "7200", devices: [] };
    act(() => store.bump());
    expect(screen.getByText(S.knownLimits)).toHaveFocus();
    expect(provider.onImportFromMnemonic).not.toHaveBeenCalled();
  });

  it("keeps key recovery focus in the words when a late result arrives", async () => {
    await openImport();
    const field = screen.getByLabelText(S.phrase);
    await userEvent.click(field);
    limits.value = { state: "unknown", why: "read_failed" };
    act(() => store.bump());
    expect(field).toHaveFocus();
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(S.readFailed);
  });

  it("announces key recovery storage failure without blaming the words", async () => {
    provider.onImportFromMnemonic.mockRejectedValueOnce(new Error("failed"));
    limits.value = { state: "unlimited" };
    await openImport();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    expect(await screen.findByRole("alert")).toHaveFocus();
    expect(screen.getByLabelText(S.phrase)).not.toHaveAttribute("aria-invalid", "true");
    expect(provider.onImportFromMnemonic).toHaveBeenCalledOnce();
  });

  it("announces a changed key recovery warning while the checkbox has focus", async () => {
    limits.value = { state: "unknown", why: "read_failed" };
    await openImport();
    await userEvent.keyboard(" ");
    limits.value = { state: "unknown", why: "not_linked" };
    act(() => store.bump());
    expect(screen.getByText(S.notLinked)).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("checkbox")).toHaveFocus();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: S.useKey })).toBeDisabled();
  });

  it("shows the key's limits from the chain before storing it", async () => {
    limits.value = { state: "known", scope };
    access.data = { main: "main", block: "1000", maxProxies: 3, dailyWindow: "7200", devices: [] };
    await openImport();
    expect(screen.getByText(S.knownLimits)).toBeInTheDocument();
    expect(limits.calls.at(-1)).toMatchObject({ address: "proxy", main: "main" });
    expect(provider.onImportFromMnemonic).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: S.useKey }));
    expect(provider.onImportFromMnemonic).toHaveBeenCalledWith(expect.objectContaining({
      mnemonic: "one two three four five six seven eight nine ten eleven twelve", password: "", main: ACCOUNT.address,
    }));
  });

  it.each([["no_wallet", S.noWallet], ["read_failed", S.readFailed], ["not_linked", S.notLinked]] as const)(
    "requires the user to accept unknown limits (%s) before storing the key", async (why, message) => {
      limits.value = { state: "unknown", why };
      await openImport();
      expect(screen.getByText(message)).toBeInTheDocument();
      const use = screen.getByRole("button", { name: S.useKey });
      expect(use).toBeDisabled();
      await userEvent.click(screen.getByRole("checkbox", { name: S.acceptUnknown }));
      expect(use).toBeEnabled();
      await userEvent.click(use);
      expect(provider.onImportFromMnemonic).toHaveBeenCalledTimes(1);
    });

  it("stores nothing while the limits are being checked", async () => {
    limits.value = { state: "checking" };
    await openImport();
    expect(screen.getByText(S.checkingKey)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.useKey })).not.toBeInTheDocument();
  });

  /*
    Review of sprint 4 (medium): the import link sat on the first step, before
    any wallet was chosen, so a new browser always got "limits not known".
  */
  it("asks for the wallet and account before the words", async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: S.advanced }));
    expect(screen.getByText(S.importAfterWallet)).toBeInTheDocument();
    expect(screen.queryByLabelText(S.phrase)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
    // Positive twin: with the wallet chosen, the words can be typed, and no setup was started.
    expect(await screen.findByLabelText(S.phrase)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: S.confirm })).not.toBeInTheDocument();
  });

  it("requires the same explicit confirmation for a key with no limits at all", async () => {
    limits.value = { state: "unlimited" };
    await openImport();
    expect(screen.getByText(S.unlimited)).toBeInTheDocument();
    const use = screen.getByRole("button", { name: S.useKey });
    expect(use).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: S.acceptUnlimited }));
    await userEvent.click(use);
    expect(provider.onImportFromMnemonic).toHaveBeenCalledTimes(1);
  });

  it("refuses a phrase that is too short without reading anything", async () => {
    await reachImport();
    await userEvent.type(screen.getByLabelText(S.phrase), "one two three");
    await userEvent.click(screen.getByRole("button", { name: S.checkKey }));
    expect(screen.getByRole("alert")).toHaveTextContent(S.shortPhrase);
    expect(limits.calls).toHaveLength(0);
  });
});

describe("choosing a wallet", () => {
  it("asks the wallet to allow this site before listing its accounts", async () => {
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(wallet.connect).toHaveBeenCalledWith("talisman");
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeInTheDocument();
  });

  it("stays on the wallet list and says why when the wallet does not answer", async () => {
    wallet.connect.mockResolvedValueOnce(false);
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.walletRefused);
    expect(screen.queryByRole("button", { name: /My wallet/ })).not.toBeInTheDocument();
  });

  it("does not ask a wallet that allowed this site already", async () => {
    wallet.status = { talisman: "connected" };
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeInTheDocument();
  });
});


describe("when the chosen wallet shares no accounts", () => {
  const retry = () => screen.getByRole("button", { name: "Check wallet again" });

  async function openEmpty() {
    wallet.status = { talisman: "connected" };
    wallet.accounts = [{ ...ACCOUNT, name: "Other wallet account", source: "subwallet-js" }];
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT?view=simple"]}><ConnectWallet /><Where /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  }

  it("focuses the empty wallet action and then the newly shared address", async () => {
    await openEmpty();
    expect(retry()).toHaveFocus();
    expect(retry()).toHaveClass("min-h-[44px]", "min-w-[44px]");
    await act(async () => { wallet.accounts = [ACCOUNT]; store.bump(); });
    expect(await screen.findByRole("button", { name: /My wallet/ })).toHaveFocus();
    expect(provider.onSelectWallet).not.toHaveBeenCalled();
  });

  it("asks the user to share an account, then retries only that wallet on request", async () => {
    await openEmpty();
    expect(screen.getByText(/share an address with this site/i)).toBeVisible();
    expect(screen.queryByText(/reload/i)).toBeNull();
    expect(screen.queryByText("Other wallet account")).toBeNull();
    expect(wallet.connect).not.toHaveBeenCalled();
    let finish!: () => void;
    wallet.connect.mockImplementationOnce(() => new Promise<boolean>(resolve => {
      finish = () => { wallet.accounts = [ACCOUNT]; store.bump(); resolve(true); };
    }));
    await userEvent.click(retry());
    expect(retry()).toBeDisabled();
    expect(screen.getByText(T.walletAsking)).toHaveAttribute("role", "status");
    await userEvent.click(retry());
    expect(wallet.connect.mock.calls).toEqual([["talisman"]]);
    await act(async () => finish());
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeVisible();
    expect(screen.queryByText("Check wallet again")).toBeNull();
    expect(provider.onSelectWallet).not.toHaveBeenCalled();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/DOTUSDT?view=simple");
  });

  it.each(["refused", "failed"])("can retry after a %s request and report a still-empty answer", async failure => {
    await openEmpty();
    if (failure === "refused") wallet.connect.mockResolvedValueOnce(false);
    else wallet.connect.mockRejectedValueOnce(new Error("private provider message"));
    await userEvent.click(retry());
    expect(await screen.findByRole("alert")).toHaveTextContent(T.walletRefused);
    expect(screen.queryByText(/private provider message/)).toBeNull();
    await userEvent.click(retry());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(/has not shared an address yet/i)).toHaveAttribute("role", "status");
    expect(retry()).toBeEnabled();
  });

  it("goes back to wallet discovery if the chosen wallet is gone", async () => {
    await openEmpty();
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: undefined });
    await userEvent.click(retry());
    expect(await screen.findByRole("button", { name: C.recheck })).toHaveFocus();
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/DOTUSDT?view=simple");
  });

  it("keeps a late refusal on the account screen that made the request", async () => {
    await openEmpty();
    let finish!: () => void;
    wallet.connect.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = () => resolve(false); }));
    await userEvent.click(retry());
    await userEvent.click(screen.getByRole("button", { name: C.backToWallets }));
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    await act(async () => finish());
    expect(retry()).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("never lists another wallet's accounts when the selected extension is cleared", async () => {
    await openEmpty();
    act(() => { Object.assign(provider, { selectedExtension: undefined }); store.bump(); });
    expect(screen.queryByText("Other wallet account")).toBeNull();
    expect(screen.getByText("Choose a wallet to see its addresses.")).toBeVisible();
    expect(screen.queryByText("Check wallet again")).toBeNull();
    expect(screen.getByRole("button", { name: C.backToWallets })).toHaveFocus();
  });
});

describe("getting a wallet", () => {
  it.each([false, true])("keeps the full download names with optional breaks on mobile %s", mobile => {
    if (mobile) vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const names = mobile ? [["Nova Wallet"], ["Sub", "Wallet"]] : [["Talisman"], ["Sub", "Wallet"], ["Polkadot", ".js"]];
    for (const parts of names) {
      const name = parts.join("");
      const link = screen.getByRole("link", { name });
      expect(link.textContent).toBe(name);
      expect.soft(link.querySelectorAll("wbr")).toHaveLength(parts.length - 1);
      if (parts.length > 1) {
        const boundary = link.querySelector("wbr");
        expect.soft(boundary?.previousSibling?.textContent).toBe(parts[0]);
        expect.soft(boundary?.nextSibling?.textContent).toBe(parts[1]);
      }
    }
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(provider.onSelectExtension).not.toHaveBeenCalled();
  });

  it("offers three desktop wallets and three steps when none is usable", () => {
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    expect(WALLET_NAMES).toEqual({ nova: "Nova Wallet", talisman: "Talisman", subwallet: "SubWallet", polkadotJs: "Polkadot.js" });
    expect(screen.getByRole("link", { name: WALLET_NAMES.talisman })).toHaveAttribute("href", "https://talisman.xyz/");
    for (const name of [WALLET_NAMES.talisman, WALLET_NAMES.subwallet, WALLET_NAMES.polkadotJs]) {
      expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
    }
    expect(screen.getByRole("link", { name: WALLET_NAMES.subwallet })).toHaveAttribute("href", "https://www.subwallet.app/");
    expect(screen.getByRole("link", { name: WALLET_NAMES.polkadotJs })).toHaveAttribute("href", "https://polkadot.js.org/extension/");
    expect(screen.queryByRole("link", { name: WALLET_NAMES.nova })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(window.injectedWeb3).toBeUndefined();
  });
  it("finds a late wallet without reloading or changing the route", async () => {
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT?view=simple"]}><ConnectWallet /><Where /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: C.recheck }));
    expect(screen.getByText(C.notFound)).toHaveAttribute("role", "status");
    Object.defineProperty(window, "injectedWeb3", { value: { talisman: { enable: vi.fn() } }, configurable: true });
    await userEvent.click(screen.getByRole("button", { name: C.recheck }));
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(wallet.connect).toHaveBeenCalledWith("talisman");
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeVisible();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/DOTUSDT?view=simple");
  });
  it("offers Nova Wallet and SubWallet on a phone, and no extension that needs a computer", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    for (const name of [WALLET_NAMES.nova, WALLET_NAMES.subwallet]) expect(screen.getByRole("link", { name })).toBeVisible();
    for (const name of [WALLET_NAMES.talisman, WALLET_NAMES.polkadotJs]) expect(screen.queryByRole("link", { name })).toBeNull();
  });
  it("registers a late mobile wallet only after it exposes a connection method", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    const injection: { enable?: () => void } = {};
    vi.stubGlobal("walletExtension", { isNovaWallet: true });
    Object.defineProperty(window, "injectedWeb3", { value: { "polkadot-js": injection }, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);

    await userEvent.click(screen.getByRole("button", { name: C.recheck }));
    expect(wallet.register).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Nova Wallet/ })).not.toBeInTheDocument();
    expect(screen.getByText(C.notFound)).toBeVisible();

    const enable = vi.fn();
    injection.enable = enable;
    await userEvent.click(screen.getByRole("button", { name: C.recheck }));
    expect(wallet.register).toHaveBeenCalledWith("polkadot-js", "installed");
    expect(screen.getByRole("button", { name: /Nova Wallet/ })).toBeEnabled();
    expect(enable).not.toHaveBeenCalled();
    expect(wallet.connect).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Nova Wallet/ }));
    expect(provider.onSelectExtension).toHaveBeenCalledWith({ id: "polkadot-js", title: "Nova Wallet" });
    expect(wallet.connect).toHaveBeenCalledWith("polkadot-js");
  });

  it("keeps mobile setup help when only an unsupported Nova alias was injected", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    vi.stubGlobal("walletExtension", { isNovaWallet: true });
    wallet.status = {};
    const enable = vi.fn();
    Object.defineProperty(window, "injectedWeb3", { value: { novawallet: { enable } }, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: C.recheck }));
    expect(wallet.register).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Nova Wallet/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nova Wallet" })).toBeVisible();
    expect(enable).not.toHaveBeenCalled();
  });

  it("omits an unavailable connection option on a phone even if the provider remembers it", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = { "subwallet-js": "installed" };
    Object.defineProperty(window, "injectedWeb3", { value: {}, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /SubWallet/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "SubWallet" })).toBeVisible();
  });

  it("returns to discovery if the wallet disappears between display and selection", async () => {
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT?view=simple"]}><ConnectWallet /><Where /></MemoryRouter>);
    const detected = screen.getByRole("button", { name: /Talisman/ });
    expect(detected).toBeEnabled();
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    await userEvent.click(detected);
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(provider.onSelectExtension).not.toHaveBeenCalled();
    expect(screen.getByText(C.notFound)).toBeVisible();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/DOTUSDT?view=simple");
  });

  it("keeps a rejected wallet connection retryable", async () => {
    wallet.connect.mockRejectedValueOnce(new Error("private wallet error"));
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.walletRefused);
    expect(screen.queryByText("private wallet error")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    expect(await screen.findByRole("button", { name: /My wallet/ })).toBeVisible();
  });
  it("gives a phone user a clean market link to copy into a wallet browser", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    const route = "/trading/native-local%3A7?view=advanced&side=sell&amount=123.45#draft";
    render(<MemoryRouter initialEntries={[route]}><ConnectWallet /><Where /></MemoryRouter>);
    for (const name of [WALLET_NAMES.nova, WALLET_NAMES.subwallet, C.marketLink]) {
      expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "trade-focus");
    }
    const link = screen.getByRole("link", { name: "Market link for your wallet" }) as HTMLAnchorElement;
    expect(link.href).toBe(window.location.origin + "/trading/native-local%3A7?view=simple");
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Copy the market link" }));
    expect(write).toHaveBeenCalledWith(link.href);
    expect(await screen.findByText("You can paste the market link now.")).toBeVisible();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/native-local%3A7?view=advanced&side=sell&amount=123.45");
    expect(wallet.connect).not.toHaveBeenCalled();
  });

  it("keeps the hosted path and only the market when a wallet opens a hash-routed link", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    const original = window.location.href;
    try {
      window.history.replaceState(null, "", "/app/index.html?draft=private#/trading/native-local%3A7?amount=123.45");
      render(<HashRouter><ConnectWallet /></HashRouter>);
      const link = screen.getByRole("link", { name: "Market link for your wallet" }) as HTMLAnchorElement;
      const destination = new URL(link.href);
      expect(destination.origin).toBe(window.location.origin);
      expect(destination.pathname).toBe("/app/index.html");
      expect(destination.search).toBe("");
      expect(destination.hash).toBe("#/trading/native-local%3A7?view=simple");
      expect(wallet.connect).not.toHaveBeenCalled();
    } finally {
      window.history.replaceState(null, "", original);
    }
  });

  it("keeps the phone market link usable when copying is denied and lets the reader retry", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("clipboard refused"));
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT"]}><ConnectWallet /></MemoryRouter>);
    const button = screen.getByRole("button", { name: "Copy the market link" });
    await user.click(button);
    expect(await screen.findByText("Press and hold the market link to copy it.")).toBeVisible();
    const link = screen.getByRole("link", { name: "Market link for your wallet" }) as HTMLAnchorElement;
    expect(link.href).toBe(window.location.origin + "/trading/DOTUSDT?view=simple");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.relList.contains("noreferrer")).toBe(true);
    expect(screen.queryByText("You can paste the market link now.")).toBeNull();
    await user.click(button);
    expect(await screen.findByText("You can paste the market link now.")).toBeVisible();
    expect(screen.queryByText("Press and hold the market link to copy it.")).toBeNull();
    expect(write).toHaveBeenCalledTimes(2);
    expect(wallet.connect).not.toHaveBeenCalled();
  });

  it("keeps the keyboard on the copy button and sends one write while permission is pending", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    const user = userEvent.setup();
    let finish!: () => void;
    const write = vi.spyOn(navigator.clipboard, "writeText").mockImplementation(
      () => new Promise<void>(resolve => { finish = resolve; }));
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT"]}><ConnectWallet /></MemoryRouter>);
    const button = screen.getByRole("button", { name: "Copy the market link" });
    button.focus();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(write).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect(screen.getByText("You can paste the market link now.")).toBeVisible();
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute("aria-disabled", "true");
  });

  it("offers mobile wallets with honest browser instructions", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Nova Wallet" })).toHaveAttribute("href", "https://novawallet.io/");
    expect(screen.getByText(C.mobileStep)).toBeVisible();
    expect(screen.getByText(C.mobileNote)).toHaveTextContent(/save your draft before you switch browsers/i);
    expect(screen.getByRole("link", { name: "SubWallet" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Talisman" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Market link for your wallet" })).toBeNull();
  });
});

it("offers secret words for a trading key held in another browser", async () => {
  provider.proxiesAccounts = ["key-elsewhere"];
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
  await userEvent.click(await screen.findByRole("button", { name: "Use secret words for a key from another browser" }));
  expect(screen.getByLabelText(S.phrase)).toBeVisible();
});

describe("wallet discovery with mixed availability", () => {
  it("rechecks a late wallet alongside a working one without requesting access", async () => {
    wallet.status = { talisman: "installed", "subwallet-js": "installed" };
    const enable = vi.fn();
    const injected = { talisman: { enable }, "subwallet-js": {} as { enable?: () => void } };
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: injected });
    render(<MemoryRouter initialEntries={["/trading/DOTUSDT?view=simple"]}><ConnectWallet /><Where /></MemoryRouter>);
    const late = screen.getByRole("button", { name: /SubWallet/ });
    expect(late).toBeDisabled();
    expect(screen.getByRole("button", { name: /Talisman/ })).toBeEnabled();
    const retry = screen.getByRole("button", { name: /^check.*wallet/i });
    await userEvent.click(retry);
    expect(screen.getByText(C.someMissing)).toHaveAttribute("role", "status");
    expect(screen.queryByText(C.notFound)).toBeNull();
    injected["subwallet-js"].enable = enable;
    await userEvent.click(retry);
    const ready = screen.getByRole("button", { name: /SubWallet/ });
    expect(ready).toBeEnabled();
    expect(ready).toHaveFocus();
    expect(enable).not.toHaveBeenCalled();
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(provider.onSelectExtension).not.toHaveBeenCalled();
    expect(screen.getByTestId("where")).toHaveTextContent("/trading/DOTUSDT?view=simple");
    await userEvent.keyboard("{Enter}");
    expect(wallet.connect).toHaveBeenCalledWith("subwallet-js");
  });

  it("offers a focused retry if the chosen wallet disappears while another is ready", async () => {
    wallet.status = { talisman: "installed", "subwallet-js": "installed" };
    const injected = { talisman: { enable: vi.fn() }, "subwallet-js": { enable: vi.fn() } };
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: injected });
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const chosen = screen.getByRole("button", { name: /SubWallet/ });
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: { talisman: injected.talisman } });
    await userEvent.click(chosen);
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Talisman/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^check.*wallet/i })).toHaveFocus();
    expect(screen.queryByText(C.notFound)).toBeNull();
  });
});

it("focuses a newly detected wallet when the last check button disappears", async () => {
  wallet.status = {};
  Object.defineProperty(window, "injectedWeb3", { value: undefined, configurable: true });
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  const retry = screen.getByRole("button", { name: C.recheck });
  Object.defineProperty(window, "injectedWeb3", { value: { talisman: { enable: vi.fn() } }, configurable: true });
  await userEvent.click(retry);
  expect(screen.getByRole("button", { name: /Talisman/ })).toHaveFocus();
  expect(wallet.connect).not.toHaveBeenCalled();
});

it("keeps a check for the last missing wallet and clears the prior refusal", async () => {
  wallet.status = { talisman: "installed", "subwallet-js": "installed", "metamask-polkadot-snap": "installed" };
  const injected = { talisman: { enable: vi.fn() }, "subwallet-js": {} as { enable?: () => void } };
  Object.defineProperty(window, "injectedWeb3", { value: injected, configurable: true });
  wallet.connect.mockResolvedValueOnce(false);
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent(T.walletRefused);
  injected["subwallet-js"].enable = vi.fn();
  await userEvent.click(screen.getByRole("button", { name: /^check.*wallet/i }));
  expect(screen.getByRole("button", { name: /SubWallet/ })).toHaveFocus();
  expect(screen.getByRole("button", { name: /^check.*wallet/i })).toBeEnabled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(wallet.connect).toHaveBeenCalledTimes(1);
});

it("retains a recheck for a late wallet lost before provider registration catches up", async () => {
  wallet.status = {};
  Object.defineProperty(window, "injectedWeb3", { configurable: true, value: undefined });
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  const talisman = { enable: vi.fn() };
  const subwallet = { enable: vi.fn() };
  const inject = (value: object) => Object.defineProperty(window, "injectedWeb3", { configurable: true, value });
  inject({ talisman, "subwallet-js": subwallet });
  await userEvent.click(screen.getByRole("button", { name: C.recheck }));
  const late = screen.getByRole("button", { name: /SubWallet/ });
  inject({ talisman });
  await userEvent.click(late);
  expect(screen.getByRole("button", { name: C.checkWallets })).toHaveFocus();
  inject({ talisman, "subwallet-js": subwallet });
  await userEvent.click(screen.getByRole("button", { name: C.checkWallets }));
  expect(screen.getByRole("button", { name: /SubWallet/ })).toHaveFocus();
  expect(wallet.connect).not.toHaveBeenCalled();
  expect(subwallet.enable).not.toHaveBeenCalled();
});

it("does not offer discovery while a wallet access request is pending", async () => {
  wallet.status = { talisman: "installed", "subwallet-js": "installed" };
  let finish!: () => void;
  wallet.connect.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(false); }));
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  expect(screen.getByRole("button", { name: C.checkWallets })).toBeDisabled();
  await act(async () => finish());
  expect(screen.getByRole("button", { name: C.checkWallets })).toBeEnabled();
  expect(wallet.connect).toHaveBeenCalledTimes(1);
});

describe("accessible wallet choices", () => {
  it("offers breaks at wallet name boundaries while keeping the full accessible label", () => {
    wallet.status = { talisman: "installed", "subwallet-js": "installed", "polkadot-js": "installed" };
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    for (const parts of [["Talisman"], ["Sub", "Wallet"], ["Polkadot", ".js"]]) {
      const name = parts.join("");
      const button = screen.getByRole("button", { name });
      const label = within(button).getByText(name, { exact: true });
      expect(label.textContent).toBe(name);
      expect.soft(Array.from(label.childNodes, node => node.textContent)).toEqual(
        parts.length === 1 ? parts : [parts[0], "", parts[1]],
      );
      expect.soft(label.querySelectorAll("wbr")).toHaveLength(parts.length - 1);
    }
    expect(wallet.connect).not.toHaveBeenCalled();
    expect(provider.onSelectExtension).not.toHaveBeenCalled();
  });

  it("keeps the wallet name separate from readiness and the next step", () => {
    wallet.status = { talisman: "installed", "subwallet-js": "installed" };
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    const ready = screen.getByRole("button", { name: /Talisman/ });
    const waiting = screen.getByRole("button", { name: /SubWallet/ });
    expect(ready).toHaveAccessibleName("Talisman");
    expect(ready).toHaveAccessibleDescription(C.detected);
    expect(waiting).toHaveAccessibleName("SubWallet");
    expect(waiting).toHaveAccessibleDescription(C.unavailable);
    expect(waiting).toBeDisabled();
  });

  it("distinguishes matching names and address ends before choosing the second address", async () => {
    wallet.accounts = ["A", "B"].map(letter => ({
      ...ACCOUNT, name: "Savings", address: "5Grwva" + letter.repeat(38) + "utQY",
    }));
    render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
    const rows = await screen.findAllByRole("button", { name: /Savings/ });
    expect(rows).toHaveLength(2);
    for (const [i, row] of rows.entries()) {
      expect(row).toHaveAccessibleName("Savings");
      expect(row).toHaveAccessibleDescription(wallet.accounts[i].address);
      expect(row).toHaveTextContent(wallet.accounts[i].address);
    }
    expect(rows[0]).toHaveFocus();
    await userEvent.keyboard("{Tab}{Enter}");
    expect(provider.onSelectWallet).toHaveBeenCalledWith(wallet.accounts[1]);
  });
});

it.each(["before the first check", "after a missed check", "during a Space press"])(
  "keeps the focused recheck safe when the provider detects a wallet %s", async timing => {
    const user = userEvent.setup();
    wallet.status = {};
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: undefined });
    const app = () => <MemoryRouter initialEntries={["/markets"]}><ConnectWallet /><Where /></MemoryRouter>;
    const view = render(app());
    const retry = screen.getByRole("button", { name: C.recheck });
    act(() => retry.focus());
    if (timing !== "before the first check") {
      await user.keyboard("{Enter}");
      expect(screen.getByText(C.notFound)).toBeVisible();
      expect(retry).toHaveFocus();
    }
    const holding = timing === "during a Space press";
    if (holding) await user.keyboard("[Space>]");
    // The provider publishes its own detection result independently of this button.
    const enable = vi.fn();
    Object.defineProperty(window, "injectedWeb3", { configurable: true, value: { "subwallet-js": { enable } } });
    wallet.status = { "subwallet-js": "installed" };
    view.rerender(app());
    expect.soft(retry).toHaveFocus();
    expect.soft(screen.queryByText(C.notFound)).toBeNull();
    await user.keyboard(holding ? "[/Space]" : "{Enter}");
    const choice = screen.getByRole("button", { name: WALLET_NAMES.subwallet });
    expect(choice).toHaveFocus();
    expect(choice).toHaveAccessibleDescription(C.detected);
    expect(screen.queryByRole("button", { name: C.recheck })).toBeNull();
    expect(screen.getByTestId("where")).toHaveTextContent("/markets");
    expect(enable).not.toHaveBeenCalled();
    expect(wallet.connect).not.toHaveBeenCalled();
  }
);

it("updates an untouched guide without taking focus when discovery finishes", () => {
  wallet.status = {};
  const app = () => <MemoryRouter><ConnectWallet /></MemoryRouter>;
  const view = render(app());
  expect(screen.getByRole("button", { name: C.recheck })).toBeVisible();
  wallet.status = { talisman: "installed" };
  view.rerender(app());
  expect(screen.queryByRole("button", { name: C.recheck })).toBeNull();
  expect(screen.getByRole("button", { name: WALLET_NAMES.talisman })).not.toHaveFocus();
  expect(wallet.connect).not.toHaveBeenCalled();
});

it("keeps the mixed wallet check focused until the user finishes checking the missing wallet", async () => {
  wallet.status = { talisman: "installed", "subwallet-js": "installed" };
  const app = () => <MemoryRouter><ConnectWallet /></MemoryRouter>;
  const view = render(app());
  const retry = screen.getByRole("button", { name: C.checkWallets });
  await userEvent.click(retry);
  expect(retry).toHaveFocus();
  expect(screen.getByText(C.someMissing)).toBeVisible();
  const enable = vi.fn();
  Object.defineProperty(window, "injectedWeb3", {
    configurable: true, value: { talisman: { enable }, "subwallet-js": { enable } },
  });
  view.rerender(app());
  expect.soft(retry).toHaveFocus();
  expect.soft(screen.queryByText(C.someMissing)).toBeNull();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: WALLET_NAMES.subwallet })).toHaveFocus();
  expect(screen.queryByRole("button", { name: C.checkWallets })).toBeNull();
  expect(enable).not.toHaveBeenCalled();
  expect(wallet.connect).not.toHaveBeenCalled();
});

it("removes the setup links before focusing the newly checked wallet", async () => {
  wallet.status = {};
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  const retry = screen.getByRole("button", { name: C.recheck });
  act(() => retry.focus());
  const linksAtFocus: number[] = [];
  const record = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLElement && event.target.matches("[data-extension]"))) return;
    linksAtFocus.push(screen.queryAllByRole("link").length);
  };
  document.addEventListener("focusin", record);
  try {
    await userEvent.keyboard("{Enter}");
  } finally {
    document.removeEventListener("focusin", record);
  }
  expect(screen.getByRole("button", { name: WALLET_NAMES.talisman })).toHaveFocus();
  expect(linksAtFocus).toEqual([0]);
});

it("returns to the setup check when the last usable wallet disappears during a mixed check", async () => {
  wallet.status = { talisman: "installed", "subwallet-js": "installed" };
  render(<MemoryRouter><ConnectWallet /></MemoryRouter>);
  act(() => screen.getByRole("button", { name: C.checkWallets }).focus());
  Object.defineProperty(window, "injectedWeb3", { configurable: true, value: undefined });
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: C.recheck })).toHaveFocus();
  expect(screen.getByText(C.notFound)).toBeVisible();
  expect(wallet.connect).not.toHaveBeenCalled();
});

it("releases the check when the user moves to Close before automatic discovery", () => {
  wallet.status = {};
  const app = () => <MemoryRouter><ConnectWallet /></MemoryRouter>;
  const view = render(app());
  act(() => screen.getByRole("button", { name: C.recheck }).focus());
  const close = screen.getByRole("button", { name: /close/i });
  act(() => close.focus());
  wallet.status = { talisman: "installed" };
  view.rerender(app());
  expect(screen.queryByRole("button", { name: C.recheck })).toBeNull();
  expect(close).toHaveFocus();
  expect(wallet.connect).not.toHaveBeenCalled();
});

it.each([true, false])("handles discovery after an unfocused pointer press, cancelled %s", cancelled => {
  wallet.status = {};
  const app = () => <MemoryRouter><ConnectWallet /></MemoryRouter>;
  const view = render(app());
  const retry = screen.getByRole("button", { name: C.recheck });
  act(() => { retry.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
  if (cancelled) act(() => { retry.dispatchEvent(new Event("pointercancel", { bubbles: true })); });
  wallet.status = { talisman: "installed" };
  view.rerender(app());
  expect(retry.isConnected).toBe(!cancelled);
  if (!cancelled) act(() => retry.click());
  const choice = screen.getByRole("button", { name: WALLET_NAMES.talisman });
  expect(document.activeElement === choice).toBe(!cancelled);
  expect(wallet.connect).not.toHaveBeenCalled();
});
