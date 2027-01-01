// @vitest-environment jsdom
import userEvent from "@testing-library/user-event";
import { act, cleanup, fireEvent, render as renderPage, screen, waitFor, within } from "@testing-library/react";
import { useState, type PropsWithChildren } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { mainnet, sepolia } from "viem/chains";
import { CHAIN } from "@/config/brand";
import { BRIDGE_CHAINS } from "@/config/bridge";
import { BRIDGE as B } from "@/copy/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { MemoryRouter } from "react-router-dom";
import { Bridge } from "./Bridge";

const wallet = vi.hoisted(() => ({
  live: true,
  loading: false,
  pauseSelection: false,
  assetBalance: 5 as number | undefined,
  decimals: 12,
  ids: new Map<string, string>(),
  nativeBalance: 2 as number | null,
  relayerFee: undefined as bigint | undefined,
  terms: {} as object,
  refresh: vi.fn(),
  chainId: 0,
  main: "trader",
  evm: "0x1234567890123456789012345678901234567890",
  client: {} as object | undefined,
  open: vi.fn(),
  inbound: vi.fn(),
  outbound: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
import { activeNetwork } from "@/config/activeNetwork";
vi.mock("@/config/bridge", async (original) => {
  const real = await original<typeof import("@/config/bridge")>();
  // The form works for every coin in the settings. Which ones the route offers is in src/config/bridge.test.ts.
  return { ...real, getRouteSupportedTokens: () => real.SEPOLIA_PDEX_TOKENS, get RELAYER_FEE() { return wallet.relayerFee ?? real.RELAYER_FEE; } };
});
vi.mock("@/lib/hyperbridge/useBridgeTerms", () => ({ useBridgeTerms: () => ({ ...wallet.terms, refresh: wallet.refresh }) }));
vi.mock("@/config/wagmi", () => ({ get bridgeExecutionEnabled() { return wallet.live; } }));
vi.mock("@/components/bridge/Web3ModalProvider", () => ({ BridgeWalletProvider: ({ children }: PropsWithChildren) => children }));
vi.mock("@/components/bridge/BridgeProvider", () => ({
  BridgeProvider: ({ children }: PropsWithChildren) => children,
  useBridgeProvider: () => {
    const [isEvmSource, setSource] = useState(true);
    const [selectedAsset, select] = useState({ id: "weth" });
    return {
      sourceBalancesLoading: wallet.loading,
      isEvmSource, selectedAsset,
      onSwitchChain: () => { if (!wallet.pauseSelection) setSource(prev => !prev); },
      onSelectAsset: (asset: { id: string }) => { if (!wallet.pauseSelection) select(asset); },
      setTransferAmount: vi.fn(), selectedAssetBalance: wallet.assetBalance, substrateAssetIds: wallet.ids,
      substrateDecimals: new Map([["WETH", wallet.decimals], ["USDT", 6]]),
    };
  },
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: wallet.main } }),
}));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }),
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: wallet.evm || undefined, isConnected: true, chainId: wallet.chainId }),
  useWalletClient: () => ({ data: wallet.client }),
}));
vi.mock("@web3modal/wagmi/react", () => ({ useWeb3Modal: () => ({ open: wallet.open }) }));
vi.mock("@/lib/hyperbridge/useSubstrateNativeBalance", () => ({
  useSubstrateNativeBalance: () => ({ balance: wallet.nativeBalance }),
}));
vi.mock("@/lib/hyperbridge/ethereumToSubstrate", () => ({ transferTokens: wallet.inbound }));
vi.mock("@/lib/hyperbridge/substrateToEthereum", () => ({ transferSubstrateToEvm: wallet.outbound }));
vi.mock("sonner", () => ({ toast: { info: wallet.info, error: wallet.error, success: wallet.success } }));

const home = BRIDGE_CHAINS.polkadex.name;
const away = BRIDGE_CHAINS.sepolia.name;
const intoWallet = `Check your ${home} wallet for the coins. Once they arrive, use Add funds to trade.`;
const toOtherWallet = `Check your ${away} wallet for the coins.`;
const enterAmount = () => fireEvent.change(screen.getByRole("textbox"), { target: { value: "1" } });
const swap = () => fireEvent.click(screen.getByRole("button", { name: /swap direction/i }));
const send = () => fireEvent.click(screen.getByRole("button", { name: /^(Bridge|Withdraw|Send) ETH$/ }));

beforeEach(() => {
  vi.resetAllMocks();
  wallet.live = true;
  wallet.loading = false;
  wallet.pauseSelection = false;
  wallet.assetBalance = 5;
  wallet.decimals = 12;
  wallet.ids = new Map([["WETH", "3"]]);
  wallet.nativeBalance = 2;
  wallet.relayerFee = undefined;
  wallet.terms = { status: "ready", terms: { fee: 0n, least: 1n, most: null } };
  activeNetwork.network = "testnet";
  wallet.chainId = sepolia.id;
  wallet.main = "trader";
  wallet.evm = "0x1234567890123456789012345678901234567890";
  wallet.client = {};
});

it.each(["", "trader"])("shows a read-only route and fee preview with main wallet '%s'", main => {
  wallet.live = false;
  wallet.main = main;
  render(<Bridge />);
  expect(screen.getByRole("status")).toHaveTextContent("Preview only. You can check the route and fees here. Sending is turned off.");
  enterAmount();
  for (let i = 0; i < 2; i++) {
    expect(screen.getByText("You receive")).toBeVisible();
    expect(screen.getByText("Your wallet shows this fee.")).toBeVisible();
    const feeCoin = i === 0 ? "ETH" : CHAIN.nativeSymbol;
    expect(screen.getByText(`Your wallet also pays a network fee in ${feeCoin}. The amount above leaves it out.`)).toBeVisible();
    expect(screen.queryByText(/you hold none|you do not hold any/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /connect|send ETH|bridge ETH|withdraw ETH/i })).toBeNull();
    expect(screen.queryByText(/connected .*wallet/i)).toBeNull();
    swap();
  }
  expect(wallet.open).not.toHaveBeenCalled();
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it.each([true, false])("uses a raised route only beside the bridge action (live %s)", live => {
  wallet.live = live;
  render(<Bridge />);
  for (const target of [home, away]) {
    if (target === away) swap();
    const selected = screen.getByRole("button", { name: `To ${target}`, pressed: true });
    if (live) {
      expect(selected).toHaveClass("bg-surface-2", "text-text");
      expect(selected).not.toHaveClass("bg-accent");
    } else {
      expect(selected).toHaveClass("bg-accent", "text-on-accent");
    }
  }
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("names both directions and explains the unavailable maximum", () => {
  render(<Bridge />);
  expect(screen.getByText("Move coins between two networks.")).toBeVisible();
  expect(screen.getByRole("button", { name: `To ${home}` })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: `To ${away}` })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByText(`Keep some ETH for fees on ${away}. We cannot tell how much, so Max is off.`)).toBeVisible();
  for (const label of [B.from, B.to, B.maxUnknown("ETH", away)]) {
    expect.soft(screen.getByText(label)).toHaveClass("text-xs");
  }
  expect(screen.getByText(intoWallet)).toBeVisible();
  swap();
  expect(screen.getByText(toOtherWallet)).toBeVisible();
  expect(screen.queryByText(/2-3 mins/)).toBeNull();
});

it.each([
  ["in", away, intoWallet],
  ["out", home, toOtherWallet],
] as const)("explains the destination and reports only source submission for %s", async (dir, from, nextStep) => {
  const write = dir === "in" ? wallet.inbound : wallet.outbound;
  let finish!: (id: string) => void;
  write.mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
  render(<Bridge />);
  if (dir === "out") swap();
  enterAmount();
  send();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(expect.objectContaining({
    amount: "1", recipient: dir === "in" ? wallet.main : wallet.evm,
  }));
  expect(screen.getByRole("button", { name: "Waiting for your wallet and the network..." })).toBeDisabled();
  expect(wallet.info).not.toHaveBeenCalled();
  await act(async () => finish("source-reference"));
  expect(wallet.info).toHaveBeenCalledWith(`Request sent on ${from}.`, { description: nextStep });
  expect(wallet.success).not.toHaveBeenCalled();
});

it.each([
  ["in", { code: 4001 }],
  ["out", { cause: { cause: { code: 4001 } } }],
  ["in", new BridgeStopped("wallet", { code: 4001 })],
] as const)("gives a remedy for an explicit wallet refusal on %s", async (dir, error) => {
  (dir === "in" ? wallet.inbound : wallet.outbound).mockRejectedValueOnce(error);
  render(<Bridge />);
  if (dir === "out") swap();
  enterAmount();
  send();
  await waitFor(() => expect(wallet.error).toHaveBeenCalledWith(
    "Your wallet turned down this request.", { description: "Check recent sends in your wallet before you try again." },
  ));
  expect(wallet.success).not.toHaveBeenCalled();
});

it.each(["in", "out"] as const)("keeps an unconfirmed %s result unknown and hides raw error text", async dir => {
  const error = { message: "RPC rejected receipt lookup", code: -32000, cause: {} };
  error.cause = error;
  (dir === "in" ? wallet.inbound : wallet.outbound).mockRejectedValueOnce(error);
  render(<Bridge />);
  if (dir === "out") swap();
  enterAmount();
  send();
  await waitFor(() => expect(wallet.error).toHaveBeenCalledWith(
    "We could not check if the coins were sent.",
    { description: "Check recent sends in your wallet before you send again." },
  ));
  expect(wallet.success).not.toHaveBeenCalled();
});

it.each(["wallet", "waiting", "approval", "trial", "unread"] as const)("says that no coins were sent when it stopped before sending (%s)", async (reason) => {
  wallet.inbound.mockRejectedValueOnce(new BridgeStopped(reason));
  render(<Bridge />);
  enterAmount();
  send();
  await waitFor(() => expect(wallet.error).toHaveBeenCalledExactlyOnceWith(B.notSent, { description: B.stopped[reason] }));
  expect(wallet.info).not.toHaveBeenCalled();
});

it("says that the network turned a sent request down, and that the coins did not move", async () => {
  wallet.inbound.mockRejectedValueOnce(new BridgeStopped("refused"));
  render(<Bridge />);
  enterAmount();
  send();
  await waitFor(() => expect(wallet.error).toHaveBeenCalledExactlyOnceWith(B.refused, { description: B.afterRefused }));
});

it("asks for the EVM wallet when its sending client is missing but can still receive there", async () => {
  wallet.client = undefined;
  render(<Bridge />);
  enterAmount();
  fireEvent.click(screen.getByRole("button", { name: `Connect wallet on ${away}` }));
  expect(wallet.open).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: /^(Bridge|Send) ETH$/ })).toBeDisabled();
  swap();
  send();
  expect(wallet.outbound).toHaveBeenCalledWith(expect.objectContaining({ recipient: wallet.evm }));
});

it("requires the receiving address even if the wallet reports a connection", () => {
  wallet.evm = "";
  render(<Bridge />);
  swap();
  enterAmount();
  expect(screen.getByRole("button", { name: `Connect wallet on ${away}` })).toBeVisible();
  expect(screen.getByRole("button", { name: /^(Withdraw|Send) ETH$/ })).toBeDisabled();
});

it("names the required wallet when opening the live route signed out", () => {
  wallet.main = "";
  render(<Bridge />);
  expect(screen.getByText(`Connect your ${CHAIN.name} wallet to send coins.`)).toBeVisible();
});

it("asks to switch networks before sending but accepts the same address for receiving", () => {
  wallet.chainId = mainnet.id;
  const page = render(<Bridge />);
  enterAmount();
  const switchNetwork = screen.getByRole("button", { name: `Switch to ${away}` });
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
  fireEvent.click(switchNetwork);
  expect(wallet.open).toHaveBeenCalledWith({ view: "Networks" });
  expect(wallet.inbound).not.toHaveBeenCalled();

  swap();
  expect(screen.getByText("Linked wallet")).toBeVisible();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeEnabled();
  swap();
  wallet.chainId = sepolia.id;
  page.rerender(<Bridge />);
  expect(screen.queryByRole("button", { name: `Switch to ${away}` })).toBeNull();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeEnabled();
});

it("keeps the testnet bridge off mainnet even with a connected wallet", () => {
  activeNetwork.network = "mainnet";
  render(<Bridge />);
  expect(screen.getByRole("status")).toHaveTextContent(/mainnet/i);
  expect(screen.queryByText(/sepolia/i)).toBeNull();
  expect(screen.queryByRole("button", { name: /send|withdraw|bridge ETH/i })).toBeNull();
});

const context = { genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" };
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" } } }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({
  useOrderbookService: () => ({ assets: [{ id: "local:7", ticker: "USDT", decimal: 6 }] }),
}));
function render(ui: React.ReactElement, overrides?: Record<string, unknown>) {
  const state = overrides && { addFunds: { ...context, version: 1, mainAddress: "trader", assetId: "local:7", amount: "9007199254740993.000001", ...overrides } };
  return renderPage(ui, { wrapper: ({children}) => <MemoryRouter initialEntries={[{ pathname: "/wallet/bridge", state }]}>{children}</MemoryRouter> });
}
it.each([true, false])("shows the exact inbound trade need independently of the source amount (live=%s)", live => {
  wallet.live = live;
  const page = render(<Bridge />, {});
  const need = "Your trade needs another 9007199254740993.000001 USDT.";
  expect(screen.getByText(need)).toBeVisible();
  expect(screen.getByRole("textbox")).toHaveValue("");
  swap();
  expect(screen.queryByText(need)).toBeNull();
  swap();
  wallet.main = "other";
  page.rerender(<Bridge />);
  expect(screen.queryByText(need)).toBeNull();
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.open).not.toHaveBeenCalled();
});
it.each([{ genesisHash: "other" }, { venueId: 1 }, { assetId: "local:8" }])("hides unrecognized trade needs %o", overrides => {
  render(<Bridge />, overrides);
  expect(screen.queryByText(/Your trade needs/)).toBeNull();
});
it.each([null, "0.0000001"])("shows just the requested coin when its shortfall is unavailable (%s)", amount => {
  render(<Bridge />, { amount });
  expect(screen.getByText("Your trade needs USDT.")).toBeVisible();
  expect(screen.getByRole("textbox")).toHaveValue("");
});

it("shows a decimal example on a bad bridge amount and clears it on correction", () => {
  render(<Bridge />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "1..2" } });
  const warning = screen.getByText(/digits/i);
  expect(warning).toHaveTextContent(/amount.*0[.]5/i);
  enterAmount();
  expect(warning).not.toBeInTheDocument();
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("describes the source fee before confirmation in both preview directions", () => {
  wallet.live = false;
  render(<Bridge />);
  enterAmount();
  for (const coin of ["ETH", CHAIN.nativeSymbol]) {
    expect(screen.getByText("Network fee in " + coin)).toBeVisible();
    expect(screen.getByText(/before you confirm/i)).toBeVisible();
    expect(screen.queryByText(/before you approve/i)).toBeNull();
    expect(screen.getByText("Your wallet shows this fee.")).toBeVisible();
    swap();
  }
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("explains how to fund a wallet with no fee coin without another bridge attempt", () => {
  wallet.nativeBalance = 0;
  render(<Bridge />);
  enterAmount();
  const warning = screen.getByRole("alert");
  expect(warning).toHaveTextContent("1.5 " + CHAIN.nativeSymbol);
  expect(warning).toHaveTextContent("ETH");
  expect(warning).toHaveTextContent(/from another wallet/i);
  expect(warning).not.toHaveTextContent(/bridge .*first|faucet|nothing to do/i);
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it.each([[0.5, "1"], [0.49999999, "1.00000001"], [1.49999999, "less than 0.000001"]] as const)(
  "distinguishes the extra fee coin needed from the total when the balance is %s", (held, extra) => {
    wallet.nativeBalance = held;
    render(<Bridge />);
    enterAmount();
    expect(screen.getByText("1.5 " + CHAIN.nativeSymbol)).toBeVisible();
    expect(screen.getByText("You need " + extra + " " + CHAIN.nativeSymbol + " more.")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Move more");
  },
);

it("never rounds a small positive receipt down to zero", () => {
  wallet.live = false;
  render(<Bridge />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "0.0000001" } });
  expect(screen.getAllByText("less than 0.000001 ETH")).toHaveLength(1);
  expect(screen.queryByText("0 ETH")).toBeNull();
});

it("keeps a true zero separate from a receipt below display precision", () => {
  wallet.live = false;
  render(<Bridge />);
  expect(screen.queryByText(/less than 0.000001/)).toBeNull();
  expect(screen.getAllByText("0 ETH")).toHaveLength(1);
});

it("links a bad bridge amount to its remedy and clears it after correction", () => {
  render(<Bridge />);
  const amount = screen.getByRole("textbox", { name: "Amount" });
  fireEvent.change(amount, { target: { value: "1..2" } });
  expect(amount).toHaveAttribute("aria-invalid", "true");
  expect(amount).toHaveAccessibleDescription(/digits.*0[.]5/i);
  expect.soft(screen.getByRole("alert")).toHaveClass("text-xs");
  enterAmount();
  expect(amount).not.toHaveAttribute("aria-invalid", "true");
  expect(amount).not.toHaveAccessibleDescription(/digits/i);
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it("links the disabled bridge maximum to its fee reason until the direction changes", async () => {
  const user = userEvent.setup();
  render(<Bridge />);
  const max = screen.getByRole("button", { name: "Max" });
  const amount = screen.getByRole("textbox", { name: "Amount" });
  expect(max).toBeDisabled();
  expect(max).toHaveAccessibleDescription(/Keep some ETH.*Max is off/i);
  expect(amount).toHaveAccessibleDescription(/Keep some ETH.*Max is off/i);
  const change = screen.getByRole("button", { name: "Swap direction" });
  change.focus();
  await user.keyboard("{Enter}");
  expect(change).toHaveFocus();
  // The previous source controls disappear while the next balance loads.
  const outboundMax = screen.getByRole("button", { name: "Max" });
  expect(outboundMax).toBeEnabled();
  expect.soft(outboundMax).toHaveClass("text-text", "underline", "trade-focus");
  expect(outboundMax).not.toHaveAccessibleDescription(/Max is off/i);
  expect(amount).not.toHaveAccessibleDescription(/Max is off/i);
  outboundMax.focus();
  await user.keyboard("{Enter}");
  expect(amount).toHaveValue("5");
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it.each(["Swap direction", "Max"])("gives %s a full bridge touch target", name => {
  render(<Bridge />);
  const control = screen.getByRole("button", { name });
  expect(control.className).toMatch(/(?:min-)?h-(?:11|\[44px\])/);
  expect(control.className).toMatch(/(?:min-)?w-(?:11|\[44px\])/);
});

it("describes an empty source balance on both the amount and Max", () => {
  wallet.assetBalance = 0;
  render(<Bridge />);
  const warning = screen.getByRole("alert");
  const max = screen.getByRole("button", { name: "Max" });
  expect(max).toBeDisabled();
  expect(max).toHaveAccessibleDescription(warning.textContent!);
  expect.soft(warning).toHaveClass("text-xs");
  expect(screen.getByRole("textbox", { name: "Amount" })).toHaveAccessibleDescription(warning.textContent!);
});

it("does not refer to a missing Max control in the signed-out preview", () => {
  wallet.live = false;
  render(<Bridge />);
  expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
  expect(screen.queryByText(/Max is off/)).toBeNull();
});

it("describes the current route on the focused swap control after a reversal", async () => {
  const user = userEvent.setup();
  render(<Bridge />);
  const change = screen.getByRole("button", { name: "Swap direction" });
  expect(change).toHaveAccessibleDescription(`From ${away} To ${home}`);
  change.focus();
  await user.keyboard("{Enter}");
  expect(change).toHaveFocus();
  expect(change).toHaveAccessibleDescription(`From ${home} To ${away}`);
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("names the empty bridge coin and suggests another choice without sending", () => {
  wallet.assetBalance = 0;
  render(<Bridge />);
  const coin = screen.getByRole("combobox", { name: "Coin" });
  expect(screen.getByRole("alert")).toHaveTextContent(/ETH.*(choose|move|add)/i);
  fireEvent.change(coin, { target: { value: "usdc" } });
  expect(screen.getByRole("alert")).toHaveTextContent(/USDC.*(choose|move|add)/i);
  expect(screen.getByRole("alert")).not.toHaveTextContent("ETH");
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it("puts a tiny spendable balance in Max as a decimal the bridge accepts", () => {
  wallet.assetBalance = 0.00000001;
  render(<Bridge />);
  swap();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByRole("textbox", { name: "Amount" })).toHaveValue("0.00000001");
  expect(screen.getByText("0.00000001")).toBeVisible();
  expect(screen.queryByText(/enter the amount in digits/i)).toBeNull();
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("explains why Max cannot insert a positive value below its precision", () => {
  wallet.assetBalance = 0.000000001;
  render(<Bridge />);
  swap();
  const max = screen.getByRole("button", { name: "Max" });
  expect(max).toBeDisabled();
  expect(max).toHaveAccessibleDescription(/too small|less than/i);
  expect(screen.queryByText("0.0000")).toBeNull();
});

it("never overrides the outbound chain scale with the Ethereum scale", async () => {
  render(<Bridge />);
  swap();
  enterAmount();
  await act(async () => send());
  const request = wallet.outbound.mock.calls[0][0];
  expect(request.assetId).toBe(3);
  expect(request.expectedDecimals).toBe(12);
  expect(request).not.toHaveProperty("decimals");
});

it.each(["in", "out"])("carries exact decimal text through a %s request", async direction => {
  render(<Bridge />);
  if (direction === "out") swap();
  const amount = direction === "out" ? "0.00000001" : "1.000000000000000001";
  fireEvent.change(screen.getByRole("textbox"), { target: { value: amount } });
  await act(async () => send());
  const write = direction === "out" ? wallet.outbound : wallet.inbound;
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ amount }));
});

it.each(["missing", "different", "unconfigured"])("blocks a %s outbound asset mapping instead of sending WETH", reason => {
  if (reason === "missing") wallet.ids.clear();
  if (reason === "different") wallet.ids.set("WETH", "9");
  render(<Bridge />);
  swap();
  if (reason === "unconfigured") fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdc" } });
  enterAmount();
  const action = screen.getByRole("button", { name: /^Send (ETH|USDC)$/ });
  expect(action).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/check.*coin|choose.*coin/i);
  fireEvent.click(action);
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("refuses extra fractional digits that would round the source transfer", () => {
  render(<Bridge />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdc" } });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "1.0000009" } });
  expect(screen.getByRole("button", { name: "Send USDC" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/6.*(places|digits)/i);
});

it("never rounds Max above the spendable balance or source precision", () => {
  wallet.assetBalance = 1.000000999999999;
  render(<Bridge />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdc" } });
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByRole("textbox")).toHaveValue("1");
});

it("does not lose a digit when checking available funds", () => {
  render(<Bridge />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "5.000000000000000001" } });
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/5 ETH/);
});

it("applies source metadata to outbound Max and precision checks", () => {
  wallet.decimals = 6;
  wallet.assetBalance = 1.12345678;
  render(<Bridge />);
  swap();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  const amount = screen.getByRole("textbox");
  expect(amount).toHaveValue("1.123456");
  fireEvent.change(amount, { target: { value: "1.0000001" } });
  expect(amount).toHaveAccessibleDescription(/6.*places/i);
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
});

it("keeps missing source precision out of the submit path", () => {
  wallet.decimals = 0;
  render(<Bridge />);
  swap();
  enterAmount();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
});

it("does not offer to send from an unread balance", () => {
  wallet.assetBalance = undefined;
  render(<Bridge />);
  swap();
  enterAmount();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/check.*balance/i);
});

it("groups the preview costs by payer and keeps the receipt separate", () => {
  wallet.live = false;
  render(<Bridge />);
  enterAmount();
  const fees = screen.getByRole("region", { name: /bridge fees/i });
  const source = within(fees).getByRole("group", { name: "Paid from your wallet" });
  expect(source).toHaveTextContent("Network fee in ETH");
  expect(source).toHaveTextContent("Your wallet shows this fee.");
  expect(source).not.toHaveTextContent("You receive");
  const nothingTaken = () => {
    expect(fees).toHaveTextContent(/You receive1 ETH/);
    expect(fees).not.toHaveTextContent(/Taken from the amount|Bridge fee \(|0[.]00/);
  };
  nothingTaken();
  swap();
  nothingTaken();
  expect(source).toHaveTextContent("Network fee in " + CHAIN.nativeSymbol);
  expect(screen.queryByRole("button", { name: "Send ETH" })).toBeNull();
});

it("shows the fee that the transaction carries, in the smallest unit of the coin on each side (#413)", () => {
  wallet.relayerFee = 10n ** 16n;
  render(<Bridge />);
  enterAmount();
  const fees = screen.getByRole("region", { name: /bridge fees/i });
  expect(fees).toHaveTextContent(/Bridge fee \(1[.]00%\)0[.]01 ETH/);
  expect(fees).toHaveTextContent(/You receive0[.]99 ETH/);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
  expect(fees).not.toHaveTextContent(/Bridge fee \(|NaN|Infinity/);
  wallet.relayerFee = 10n ** 10n;
  swap();
  enterAmount();
  expect(fees).toHaveTextContent(/You receive0[.]99 ETH/);
});

it("describes the current receipt and unquoted source fee at the send button", () => {
  render(<Bridge />);
  enterAmount();
  const action = screen.getByRole("button", { name: "Send ETH" });
  expect(action).toHaveAccessibleDescription(/You receive 1 ETH.*network fee in ETH/i);
  swap();
  expect(action).toHaveAccessibleDescription(expect.stringContaining("network fee in " + CHAIN.nativeSymbol));
  expect(action).not.toHaveAccessibleDescription(/network fee in ETH/i);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "2" } });
  expect(action).toHaveAccessibleDescription(/You receive 2 ETH/);
  expect(wallet.outbound).not.toHaveBeenCalled();
});

it("keeps the missing fee balance with its network and announces it at Send", () => {
  wallet.nativeBalance = 0.5;
  render(<Bridge />);
  enterAmount();
  const network = screen.getByRole("group", { name: "Paid on " + CHAIN.name });
  expect(network).toHaveTextContent("You need 1 " + CHAIN.nativeSymbol + " more.");
  expect(screen.getByRole("button", { name: "Send ETH" })).toHaveAccessibleDescription(/Move more/i);
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it("replaces the receipt with a remedy at Send when the amount becomes invalid", () => {
  render(<Bridge />);
  enterAmount();
  const amount = screen.getByRole("textbox", { name: "Amount" });
  fireEvent.change(amount, { target: { value: "1..2" } });
  const action = screen.getByRole("button", { name: "Enter an amount" });
  expect(action).toBeDisabled();
  expect(action).toHaveAccessibleDescription(/digits/i);
  expect(action).not.toHaveAccessibleDescription(/You receive/i);
  enterAmount();
  expect(action).toHaveAccessibleDescription(/You receive/i);
  expect(action).not.toHaveAccessibleDescription(/digits/i);
});

it("keeps the fee descriptions separate when more than one bridge form is mounted", () => {
  render(<Bridge />);
  render(<Bridge />);
  const amounts = screen.getAllByRole("textbox", { name: "Amount" });
  fireEvent.change(amounts[0], { target: { value: "1" } });
  fireEvent.change(amounts[1], { target: { value: "2" } });
  const actions = screen.getAllByRole("button", { name: "Send ETH" });
  expect(actions[0]).toHaveAccessibleDescription(/You receive 1 ETH/);
  expect(actions[1]).toHaveAccessibleDescription(/You receive 2 ETH/);
  expect(actions[1]).not.toHaveAccessibleDescription(/You receive 1 ETH/);
});

it("names no bridge fee, and keeps the missing amount at Send until the wallet is funded", () => {
  wallet.nativeBalance = 0.5;
  const view = render(<Bridge />);
  enterAmount();
  const action = screen.getByRole("button", { name: "Send ETH" });
  expect(action).toHaveAccessibleDescription(/You receive 1 ETH/);
  expect(action).not.toHaveAccessibleDescription(/Bridge fee/);
  expect(action).toHaveAccessibleDescription(expect.stringContaining("You need 1 " + CHAIN.nativeSymbol + " more."));
  wallet.nativeBalance = 2;
  view.rerender(<Bridge />);
  expect(action).not.toHaveAccessibleDescription(/You need 1|Move more/i);
  expect(action).toHaveAccessibleDescription(/You receive 1 ETH/);
});

it("does not describe a pending wallet request as a Max problem", async () => {
  let finish!: (id: string) => void;
  wallet.inbound.mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
  render(<Bridge />);
  enterAmount();
  send();
  const pending = screen.getByRole("button", { name: /Waiting for your wallet/ });
  expect(pending).toBeDisabled();
  expect(pending).not.toHaveAccessibleDescription(/Max is off/i);
  await act(async () => finish("fixture"));
  expect(pending).toHaveAccessibleDescription(/You receive 1 ETH/);
  expect(wallet.inbound).toHaveBeenCalledOnce();
});

it("blocks inbound Send with balance guidance when the wallet read fails", () => {
  wallet.assetBalance = undefined;
  render(<Bridge />);
  enterAmount();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/check.*balance/i);
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it.each(["connect", "switch"])("provides a full touch target for the %s wallet prompt", kind => {
  if (kind === "connect") wallet.evm = "";
  else wallet.chainId = mainnet.id;
  render(<Bridge />);
  const name = kind === "connect" ? `Connect wallet on ${away}` : `Switch to ${away}`;
  const prompt = screen.getByRole("button", { name });
  expect(prompt).toHaveClass("min-h-[44px]");
  expect(prompt).toHaveAttribute("aria-haspopup", "dialog");
});

it.each(["in", "out"])("announces a pending %s request in a persistent status and clears it on return", async dir => {
  let finish!: (id: string) => void;
  const write = dir === "in" ? wallet.inbound : wallet.outbound;
  write.mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
  render(<Bridge />);
  if (dir === "out") swap();
  enterAmount();
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();
  const action = screen.getByRole("button", { name: "Send ETH" });
  action.focus();
  await userEvent.keyboard("{Enter}");
  expect(status).toHaveTextContent("Waiting for your wallet and the network...");
  expect(action).toHaveAttribute("aria-busy", "true");
  expect(write).toHaveBeenCalledOnce();
  await act(async () => finish("fixture"));
  expect(status).toBeInTheDocument();
  expect(status).toBeEmptyDOMElement();
  expect(action).not.toHaveAttribute("aria-busy", "true");
});

it.each(["lost", "moved"])("handles %s keyboard focus after a wallet refusal", async focus => {
  let decline!: (reason: unknown) => void;
  wallet.inbound.mockImplementationOnce(() => new Promise((_, reject) => { decline = reject; }));
  render(<Bridge />);
  enterAmount();
  const amount = screen.getByRole("textbox", { name: "Amount" });
  const action = screen.getByRole("button", { name: "Send ETH" });
  action.focus();
  await userEvent.keyboard("{Enter}");
  expect(action).toBeDisabled();
  amount.focus();
  if (focus === "lost") {
    amount.blur();
    expect(document.body).toHaveFocus();
  }
  await act(async () => decline({ code: 4001 }));
  expect(action).toBeEnabled();
  expect(focus === "lost" ? action : amount).toHaveFocus();
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(wallet.inbound).toHaveBeenCalledOnce();
});

it("does not move focus to Send when it did not start there", async () => {
  let finish!: (id: string) => void;
  wallet.inbound.mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }));
  render(<Bridge />);
  enterAmount();
  expect(document.body).toHaveFocus();
  send();
  await act(async () => finish("fixture"));
  expect(document.body).toHaveFocus();
});

it.each(["in", "out"])("waits for the %s source balance before reporting a read error", dir => {
  wallet.loading = true;
  wallet.assetBalance = undefined;
  wallet.ids.clear();
  const page = render(<Bridge />);
  if (dir === "out") swap();
  enterAmount();
  const action = screen.getByRole("button", { name: "Send ETH" });
  expect(action).toBeDisabled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent(/checking.*balance/i);
  expect(action).toHaveAccessibleDescription(/checking.*balance/i);
  wallet.loading = false;
  page.rerender(<Bridge />);
  expect(screen.getByRole("alert")).toHaveTextContent(dir === "out" ? /source network/i : /check.*balance/i);
  expect(action).toBeDisabled();
  wallet.ids.set("WETH", "3");
  wallet.assetBalance = 5;
  page.rerender(<Bridge />);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(action).toBeEnabled();
});

it.each(["connect", "switch"])("explains the %s step instead of a failed balance read", step => {
  if (step === "connect") wallet.evm = "";
  else wallet.chainId = mainnet.id;
  wallet.assetBalance = undefined;
  render(<Bridge />);
  enterAmount();
  const action = screen.getByRole("button", { name: "Send ETH" });
  expect(action).toBeDisabled();
  expect(screen.queryByText(/could not check your balance/i)).toBeNull();
  expect(action).toHaveAccessibleDescription(step === "connect" ? /connect wallet/i : /switch to/i);
});

it.each(["coin", "direction", "refresh"])("hides the old source balance during a %s change", change => {
  wallet.pauseSelection = true;
  wallet.loading = change === "refresh";
  wallet.assetBalance = 0.25;
  render(<Bridge />);
  if (change === "coin") fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdc" } });
  if (change === "direction") swap();
  enterAmount();
  expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("button", { name: /^Send / })).toBeDisabled();
  expect(screen.getByRole("textbox")).toHaveAccessibleDescription(/checking.*balance/i);
});

it("keeps an outbound source error separate from a missing receiving wallet", () => {
  wallet.evm = "";
  wallet.assetBalance = undefined;
  render(<Bridge />);
  swap();
  enterAmount();
  expect(screen.getByRole("alert")).toHaveTextContent(/could not check your balance/i);
  expect(screen.getByRole("button", { name: "Send ETH" })).toHaveAccessibleDescription(/connect wallet/i);
});

// The bridge's own fee, smallest amount and daily limit (#418).
const usdt = (terms: object = {}) => {
  wallet.terms = { status: "ready", terms: { fee: 1_000_000n, least: 10_000n, most: null, ...terms } };
  wallet.ids = new Map([["USDT", "777001"]]);
  render(<Bridge />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdt" } });
};
const amountIs = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const action = () => screen.getByRole("button", { name: /^(Send USDT|Enter an amount)$/ });

it("shows the bridge's fee on top of the amount and sends with the fee it showed", async () => {
  wallet.inbound.mockResolvedValue("hash");
  usdt();
  amountIs("4");
  const fees = screen.getByRole("region", { name: /bridge fees/i });
  expect(within(fees).getByRole("group", { name: "Paid from your wallet" })).toHaveTextContent("Bridge fee1 USDT");
  expect(fees).toHaveTextContent(/You receive4 USDT/);
  expect(fees).not.toHaveTextContent("Taken from the amount");
  expect(action()).toHaveAccessibleDescription(/Bridge fee 1 USDT.*You receive 4 USDT/);
  fireEvent.click(action());
  await waitFor(() => expect(wallet.success.mock.calls.length + wallet.info.mock.calls.length).toBe(1));
  expect(wallet.inbound).toHaveBeenCalledWith(expect.objectContaining({ amount: "4", shownFee: 1_000_000n }));
});

it("sends back with the fee of this chain", async () => {
  wallet.outbound.mockResolvedValue("hash");
  usdt({ fee: 2_000_000n, least: 1n });
  swap();
  amountIs("3");
  expect(screen.getByRole("region", { name: /bridge fees/i })).toHaveTextContent("Bridge fee2 USDT");
  fireEvent.click(action());
  await waitFor(() => expect(wallet.outbound).toHaveBeenCalledWith(expect.objectContaining({
    amount: "3", assetId: 777001, shownFee: 2_000_000n, token: expect.objectContaining({ id: "usdt" }) })));
});

it("keeps the fee out of Max and stops an amount that leaves nothing for it", () => {
  usdt();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByRole("textbox")).toHaveValue("4");
  expect(action()).toBeEnabled();
  amountIs("4.000001");
  expect(screen.getByRole("alert")).toHaveTextContent("The bridge fee is 1 USDT on top. You can send up to 4 USDT.");
  expect(action()).toBeDisabled();
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it("cannot send when the balance does not cover the fee", () => {
  wallet.assetBalance = 1;
  usdt();
  expect(screen.getByRole("alert")).toHaveTextContent("The bridge fee is 1 USDT. You have 1 USDT. Add more USDT to your wallet.");
  amountIs("0.5");
  expect(action()).toBeDisabled();
});

it("names the smallest amount the bridge takes", () => {
  usdt();
  amountIs("0.009999");
  expect(screen.getByRole("alert")).toHaveTextContent("Send at least 0.01 USDT.");
  expect(action()).toBeDisabled();
  amountIs("0.01");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(action()).toBeEnabled();
});

it("names the most that can still be paid out today, also in Max", () => {
  usdt({ fee: 0n, least: 1n, most: 2_500_000n });
  swap();
  amountIs("2.500001");
  expect(screen.getByRole("alert")).toHaveTextContent("The bridge can send up to 2.5 USDT today. Send less, or try again tomorrow.");
  expect(action()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByRole("textbox")).toHaveValue("2.5");
  expect(action()).toBeEnabled();
});

it.each([
  ["closed", "The bridge is not open for USDT yet."],
  ["unread", "We could not read the bridge fee. Check your connection and try again."],
])("says why nothing can be sent while the rules are %s", (status, words) => {
  usdt();
  cleanup();
  wallet.terms = { status };
  render(<Bridge />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "usdt" } });
  amountIs("1");
  expect(screen.getByRole("alert")).toHaveTextContent(words);
  expect(screen.getByRole("region", { name: /bridge fees/i })).not.toHaveTextContent("Shown before you send");
  expect(action()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  fireEvent.click(action());
  expect(wallet.inbound).not.toHaveBeenCalled();
});

it("waits for the rules before it lets anything go", () => {
  wallet.terms = { status: "reading" };
  render(<Bridge />);
  enterAmount();
  expect(screen.getByRole("button", { name: "Send ETH" })).toBeDisabled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("region", { name: /bridge fees/i })).toHaveTextContent("Bridge feeShown before you send");
});

it("tells a preview that the bridge has a fee, without a number", () => {
  wallet.live = false;
  render(<Bridge />);
  enterAmount();
  expect(screen.getByRole("region", { name: /bridge fees/i })).toHaveTextContent("Bridge feeShown before you send");
});

it.each([["changed", B.stopped.changed], ["closed", B.stopped.closed]] as const)("reads the rules again after a send that stopped because they are %s", async (reason, words) => {
  wallet.inbound.mockRejectedValue(new BridgeStopped(reason));
  usdt();
  amountIs("4");
  fireEvent.click(action());
  await waitFor(() => expect(wallet.error).toHaveBeenCalledWith("No coins were sent.", { description: words }));
  expect(wallet.refresh).toHaveBeenCalledOnce();
});

it("keeps the visible Bridge coin name in sync with the selected option before entering an amount", async () => {
  const user = userEvent.setup();
  render(<Bridge />);
  const coin = screen.getByRole("combobox", { name: B.coin });
  const field = within(coin.closest("label")!);
  function check(id: string, label: string) {
    expect(coin).toHaveValue(id);
    expect(coin).toHaveDisplayValue(label);
    expect(coin).toHaveAccessibleName(B.coin);
    // Native option text alone cannot wrap in a closed picker.
    const visible = field.queryByText(label, { selector: ":not(option)" });
    expect.soft(visible).toBeVisible();
    if (visible) expect(visible).toHaveTextContent(label);
  }
  check("weth", "ETH - Wrapped Ether");
  await user.selectOptions(coin, "usdc");
  check("usdc", "USDC - USD Coin");
  await user.selectOptions(coin, "usdt");
  check("usdt", "USDT - Tether USD");
  swap();
  check("usdt", "USDT - Tether USD");
  expect(field.queryByText("ETH - Wrapped Ether", { selector: ":not(option)" })).toBeNull();
  expect(field.queryByText("USDC - USD Coin", { selector: ":not(option)" })).toBeNull();
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
  expect(wallet.open).not.toHaveBeenCalled();
});

it.each([true, false])("keeps a directional choice tied to its source and draft (live %s)", async live => {
  wallet.live = live;
  wallet.pauseSelection = true;
  const user = userEvent.setup();
  render(<Bridge />);
  const inbound = screen.getByRole("button", { name: B.toNetwork(home) });
  const outbound = screen.getByRole("button", { name: B.toNetwork(away) });
  const change = screen.getByRole("button", { name: B.swap });
  const amount = screen.getByRole("textbox", { name: B.amount });
  const coin = screen.getByRole("combobox", { name: B.coin });
  expect.soft(change).toHaveClass("trade-focus");
  await user.type(amount, "0.12500001");
  await user.click(outbound);
  expect(change).toHaveAccessibleDescription(`From ${home} To ${away}`);
  expect(outbound).toHaveAttribute("aria-pressed", "true");
  expect(inbound).toHaveAttribute("aria-pressed", "false");
  expect(amount).toHaveValue("0.12500001");
  expect(coin).toHaveValue("weth");
  if (live) {
    expect(screen.getByRole("button", { name: /^Send / })).toBeDisabled();
    expect(amount).toHaveAccessibleDescription(/checking.*balance/i);
    expect(screen.queryByRole("button", { name: B.max })).toBeNull();
  }
  await user.click(inbound);
  expect(change).toHaveAccessibleDescription(`From ${away} To ${home}`);
  expect(inbound).toHaveAttribute("aria-pressed", "true");
  expect(amount).toHaveValue("0.12500001");
  expect(coin).toHaveValue("weth");
  expect(wallet.open).not.toHaveBeenCalled();
  expect(wallet.inbound).not.toHaveBeenCalled();
  expect(wallet.outbound).not.toHaveBeenCalled();
});
