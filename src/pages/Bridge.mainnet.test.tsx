// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ live: true, chainId: 1, inbound: vi.fn(), open: vi.fn() }));
vi.mock("@/config/activeNetwork", async (original) => {
  const { activeNetwork, ...rest } = await original<typeof import("@/config/activeNetwork")>();
  return { ...rest, activeNetwork: { ...activeNetwork, network: "mainnet", chainName: "Polkadex", bridgeSymbol: "PDEX" } };
});
vi.mock("@/config/wagmi", () => ({ get bridgeExecutionEnabled() { return page.live; } }));
vi.mock("@/lib/hyperbridge/useBridgeTerms", () => ({ useBridgeTerms: () => ({ status: "ready", terms: { fee: 1_000_000n, least: 10_000n, most: null }, refresh: vi.fn() }) }));
vi.mock("@/components/bridge/Web3ModalProvider", () => ({ BridgeWalletProvider: ({ children }: PropsWithChildren) => children }));
vi.mock("@/components/bridge/BridgeProvider", () => ({ BridgeProvider: ({ children }: PropsWithChildren) => children, useBridgeProvider: () => ({
  sourceBalancesLoading: false, isEvmSource: true, selectedAsset: { id: "usdt" }, onSwitchChain: vi.fn(), onSelectAsset: vi.fn(), setTransferAmount: vi.fn(),
  selectedAssetBalance: 5, substrateAssetIds: new Map(), substrateDecimals: new Map(),
}) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "trader" } }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: vi.fn() }) }));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: "0x1234567890123456789012345678901234567890", isConnected: true, chainId: page.chainId }), useWalletClient: () => ({ data: {} }) }));
vi.mock("@web3modal/wagmi/react", () => ({ useWeb3Modal: () => ({ open: page.open }) }));
vi.mock("@/lib/hyperbridge/useSubstrateNativeBalance", () => ({ useSubstrateNativeBalance: () => ({ balance: 2 }) }));
vi.mock("@/lib/hyperbridge/ethereumToSubstrate", () => ({ transferTokens: page.inbound }));
vi.mock("@/lib/hyperbridge/substrateToEthereum", () => ({ transferSubstrateToEvm: vi.fn() }));
const show = async () => { const { Bridge } = await import("./Bridge"); return render(<MemoryRouter><Bridge /></MemoryRouter>); };
beforeEach(() => { Object.assign(page, { live: true, chainId: 1 }); page.inbound.mockReset().mockResolvedValue("hash"); });

it("says that the mainnet bridge is not open while it has no contract", async () => {
  page.live = false;
  await show();
  expect(screen.getByRole("status")).toHaveTextContent("You can't use the bridge on mainnet yet.");
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("offers USDT from Ethereum, with no word about a test network", async () => {
  const { container } = await show();
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["USDT - Tether USD"]);
  expect(container).toHaveTextContent("Ethereum");
  expect(container).not.toHaveTextContent(/sepolia|test/i);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "4" } });
  fireEvent.click(screen.getByRole("button", { name: "Send USDT" }));
  expect(page.inbound).toHaveBeenCalledWith(expect.objectContaining({ amount: "4", shownFee: 1_000_000n }));
});

it("asks a wallet on another network to switch to Ethereum", async () => {
  page.chainId = 11155111;
  await show();
  expect(screen.getByRole("button", { name: "Switch to Ethereum" })).toBeVisible();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "4" } });
  expect(screen.getByRole("button", { name: "Send USDT" })).toBeDisabled();
});
