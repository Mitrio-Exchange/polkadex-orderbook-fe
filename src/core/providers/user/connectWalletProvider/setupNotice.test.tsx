import { renderHook } from "@testing-library/react";
import { DEVICE_SETUP } from "@/copy/deviceSetup";
import { VenueError } from "@/venue/errors";
import { ConnectWalletProvider, useConnectWalletProvider } from "./index";

const seen = vi.hoisted(() => ({ error: vi.fn(), setup: undefined as { onError(e: Error): void } | undefined }));
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({ wallet: {}, localAddresses: [] }), useExtensionAccounts: () => ({ extensionAccounts: [] }),
}));
vi.mock("../../../hooks", () => ({
  useOnChainBalances: () => ({}), useProxyAccounts: () => ({ allProxiesAccounts: [] }),
  useSingleProxyAccount: () => ({ mainProxiesAccounts: [] }), useImportProxyAccount: () => ({}),
  useImportProxyAccountMnemonic: () => ({}), useRemoveProxyAccount: () => ({}),
  useAddProxyAccount: (options: { onError(e: Error): void }) => { seen.setup = options; return {}; },
}));
vi.mock("../../user/profile", () => ({ useProfile: () => ({ selectedAddresses: {} }) }));
vi.mock("../../public/settings", () => ({ useSettingsProvider: () => ({ onHandleError: seen.error }) }));
vi.mock("../../../utils/orderbookService/venue/service", () => ({ venueService: () => ({}) }));

beforeEach(() => void seen.error.mockClear());

it.each([
  [new VenueError({ kind: "invalid", reason: "setup_review_first", message: "scope missing" }), DEVICE_SETUP.reviewFirst],
  [new Error("1010: Invalid Transaction: Inability to pay some fees"), DEVICE_SETUP.pending],
])("words a setup failure from the deck: %s", (error, words) => {
  renderHook(useConnectWalletProvider, { wrapper: ConnectWalletProvider });
  seen.setup!.onError(error);
  expect(seen.error).toHaveBeenCalledExactlyOnceWith(words);
});
