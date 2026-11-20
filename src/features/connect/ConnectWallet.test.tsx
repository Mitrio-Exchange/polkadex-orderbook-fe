import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { defaultConfig } from "@orderbook/core/config";
import { TRADE } from "@/lib/routes/wallet";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SetupRetry } from "@/lib/account/setupOutcome";

const { provider, setup, estimate, refresh, wallet } = vi.hoisted(() => ({
  wallet: { status: { talisman: "installed" } as Record<string, string>, connect: vi.fn(async (_id: string) => true) },
  provider: {
    selectedWallet: { address: "main", name: "My wallet", source: "talisman" },
    selectedExtension: { id: "talisman" }, onSelectExtension: vi.fn(), onSelectWallet: vi.fn(),
    onRegisterTradeAccount: vi.fn(async () => undefined), localTradingAccounts: [], proxiesAccounts: [],
  },
  setup: { isError: false, refetch: vi.fn(), data: undefined as unknown },
  estimate: vi.fn(async () => "1000"),
  refresh: vi.fn(),
}));
vi.mock("@aksumite/react-providers", () => ({
  useExtensions: () => ({ extensionsStatus: wallet.status }),
  useExtensionAccounts: () => ({ extensionAccounts: [provider.selectedWallet], connectExtensionAccounts: wallet.connect }),
}));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => provider }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ connectExtension: true, onToogleConnectExtension: vi.fn() }) }));
vi.mock("@orderbook/core/helpers", () => ({ getAddressFromMnemonic: () => "proxy" }));
vi.mock("@polkadot/util-crypto", () => ({ mnemonicGenerate: () => "test phrase only" }));
vi.mock("@orderbook/core/hooks/useDeviceSetup", () => ({ useDeviceSetup: () => setup, estimateDeviceSetup: estimate, refreshDeviceSetupFacts: refresh }));
vi.mock("@/config/venue", () => ({ venueNative: { symbol: "PDEX", decimals: 12 }, venueConfig: { ok: true, config: { sponsoredRegistration: true } } }));
import { ConnectWallet } from "./ConnectWallet";

beforeEach(() => {
  vi.clearAllMocks();
  wallet.status = { talisman: "installed" };
  wallet.connect.mockReset().mockResolvedValue(true);
  provider.onRegisterTradeAccount.mockReset().mockResolvedValue(undefined);
  setup.refetch.mockImplementation(async () => ({ isError: false, data: setup.data }));
  refresh.mockImplementation(async () => (setup.data as { facts: unknown }).facts);
  Object.defineProperty(window, "injectedWeb3", { value: { talisman: {} }, configurable: true });
  setup.isError = false;
  setup.data = {
    facts: { block: 1000, dailyWindow: 7200, blockTimeMs: 12000, registered: false, sponsorEligible: true, deposit: "15" },
    markets: [{ id: "native-local:7", name: "PDEX/USDT", baseAsset: { decimal: 12, ticker: "PDEX" }, quoteAsset: { decimal: 6, ticker: "USDT" } }],
    pending: null,
  };
});

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

const reachSetup = async (from = "/") => {
  render(<MemoryRouter initialEntries={[from]}><ConnectWallet /><Where /></MemoryRouter>);
  await userEvent.click(screen.getByRole("button", { name: /Talisman/ }));
  await userEvent.click(await screen.findByRole("button", { name: /My wallet/ }));
  expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: T.start }));
};

describe("connecting through a reviewed device setup", () => {
  it("requires a review and passes the displayed limits to registration before showing success", async () => {
    await reachSetup();
    expect(screen.getByText(T.walletControl)).toBeInTheDocument();
    expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({
      selectedWallet: provider.selectedWallet, mnemonic: "test phrase only",
      deviceApproval: { mode: "sponsored", scope: { markets: ["native_local:7"], max_order_notional: "1000000000", daily_notional: "5000000000", expires_at: 649000 } },
    }));
    expect(await screen.findByText(T.done)).toBeInTheDocument();
  });

  it("resumes a saved setup with its original key and scope and no new wallet request", async () => {
    const approval = { mode: "direct", scope: { markets: ["native_local:7"], max_order_notional: "100", daily_notional: "500", expires_at: 9000 }, checkOnly: true };
    setup.data = { ...(setup.data as object), pending: { proxy: "old-proxy", approval } };
    await reachSetup();
    expect(screen.getByRole("alert")).toHaveTextContent(T.pending);
    expect(screen.queryByRole("button", { name: T.confirm })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.check }));
    expect(provider.onRegisterTradeAccount).toHaveBeenCalledWith(expect.objectContaining({ mnemonic: "", resumeProxy: "old-proxy", deviceApproval: approval }));
  });

  it("keeps failed setup reads distinct from no pairs and prevents signing", async () => {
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
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    expect(provider.onRegisterTradeAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      resumeProxy: undefined, mnemonic: "test phrase only", deviceApproval: expect.objectContaining({ mode: "direct" }),
    }));
    expect(provider.onRegisterTradeAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      deviceApproval: { mode: "direct", scope: expect.any(Object) },
    }));
  });

  it("preserves typed limits when refreshing the direct setup costs fails", async () => {
    await reachSetup();
    await userEvent.click(screen.getByRole("radio", { name: T.direct }));
    const input = screen.getByLabelText(/Most per trade/);
    await userEvent.clear(input); await userEvent.type(input, "12.5");
    refresh.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.feeFailed);
    expect(input).toHaveValue("12.5"); expect(provider.onRegisterTradeAccount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    expect(await screen.findByRole("button", { name: T.confirm })).toBeEnabled();
  });

  /*
    Review 2026-11-18, 3.1 C5. finish() always went to the landing market, so a
    user who connected from another market lost it and the amount they typed.
  */
  const finishSetup = async (from: string) => {
    await reachSetup(from);
    await userEvent.click(screen.getByRole("button", { name: T.review }));
    await userEvent.click(screen.getByRole("button", { name: T.confirm }));
    await userEvent.click(await screen.findByRole("button", { name: C.startTrading }));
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
    await userEvent.click(screen.getByRole("button", { name: /Advanced/ }));
    expect(screen.getByText(C.backupFile)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Google Drive|account menu/);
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

