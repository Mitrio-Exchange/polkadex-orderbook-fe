import { renderHook } from "@testing-library/react";
import { ConnectWalletProvider, useConnectWalletProvider } from "./index";

const local = vi.hoisted(() => ({
  alert: vi.fn(), remove: vi.fn(), forget: vi.fn(), reset: vi.fn(),
}));
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: { remove: local.remove }, localAddresses: [] }),
  useExtensionAccounts: () => ({ extensionAccounts: [] }),
}));
vi.mock("../../../hooks", () => ({
  useOnChainBalances: () => ({}),
  useProxyAccounts: () => ({ allProxiesAccounts: [] }),
  useSingleProxyAccount: () => ({ mainProxiesAccounts: [] }),
  useImportProxyAccount: () => ({}),
  useImportProxyAccountMnemonic: () => ({}),
  useAddProxyAccount: () => ({}),
  useRemoveProxyAccount: () => ({}),
}));
vi.mock("../../user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { tradeAddress: "selected" }, onUserResetTradingAddress: local.reset,
}) }));
vi.mock("../../public/settings", () => ({ useSettingsProvider: () => ({ onHandleAlert: local.alert }) }));
vi.mock("../../../utils/orderbookService/venue/service", () => ({
  venueService: () => ({ forget: local.forget }),
}));

it("leaves local removal feedback to the account screen after clearing the key and session", async () => {
  const { result } = renderHook(useConnectWalletProvider, { wrapper: ConnectWalletProvider });
  await result.current.onRemoveTradingAccountFromDevice!("selected");
  expect(local.remove).toHaveBeenCalledWith("selected");
  expect(local.reset).toHaveBeenCalledOnce();
  expect(local.forget).toHaveBeenCalledWith("selected");
  expect(local.alert).not.toHaveBeenCalled();
});
