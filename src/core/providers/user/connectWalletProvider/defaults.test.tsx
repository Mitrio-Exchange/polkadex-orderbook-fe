import { renderHook } from "@testing-library/react";
import { useConnectWalletProvider } from "./index";

// No wallet is mounted. A resolved no-op would look like a successful local write.
vi.mock("@aksumite/react-providers", () => ({}));
vi.mock("../../../hooks", () => ({}));
vi.mock("../../user/profile", () => ({}));
vi.mock("../../public/settings", () => ({}));

it.each(["onExportTradeAccount", "onImportFromFile", "onRemoveTradingAccountFromDevice"] as const)(
  "keeps %s unavailable before the wallet provider mounts", action => {
    const { result } = renderHook(useConnectWalletProvider);
    expect(result.current[action]).toBeUndefined();
  },
);
