import { renderHook } from "@testing-library/react";
import { SHELL } from "@/copy/shell";
import { ProfileProvider } from "./provider";
import { useProfile } from "./useProfile";

const seen = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@orderbook/core/providers/public/settings", () => ({
  useSettingsProvider: () => ({ onHandleError: seen.error, onNotificationAccountChanged: () => {} }),
}));
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ localAddresses: [] }), useExtensionAccounts: () => ({ extensionAccounts: [] }),
}));
vi.mock("@orderbook/core/hooks", () => ({ useProxyAccounts: () => ({ allProxiesAccounts: [] }) }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({}) }));

beforeEach(() => void seen.error.mockClear());

it("says what to do when the chosen key is not in this browser", async () => {
  const { result } = renderHook(useProfile, { wrapper: ProfileProvider });
  await result.current.onUserSelectTradingAddress({ tradeAddress: "gone" });
  expect(seen.error).toHaveBeenCalledExactlyOnceWith(SHELL.keyMissing);
});

it("says what to do when the chosen wallet is not connected", async () => {
  const { result } = renderHook(useProfile, { wrapper: ProfileProvider });
  await result.current.onUserSelectMainAddress({ mainAddress: "gone" });
  expect(seen.error).toHaveBeenCalledExactlyOnceWith(SHELL.walletMissing);
});
