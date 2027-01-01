import { useConnectWalletProvider as useWallet } from "../../src/core/providers/user/connectWalletProvider";
import { useDeviceAccess as useAccess } from "../../src/core/hooks/useDeviceAccess";

// Only the This device layout cases use a synthetic address. No key or wallet operation.
const mode = new URLSearchParams(location.search).get("deviceFixture");
const address = "0x" + "22".repeat(32);
const name = mode === "loading" ? "Desk" : "MyLongDeviceNameWithNoSpacesForThisKey";
const localTradingAccounts = [{ address, meta: { name } }];

export function useConnectWalletProvider() {
  const wallet = useWallet();
  return mode ? { localTradingAccounts } : wallet;
}

export function useDeviceAccess(main: string, meta?: Parameters<typeof useAccess>[1]) {
  const synthetic = mode && mode !== "refresh";
  const access = useAccess(synthetic ? "" : main, meta);
  if (!synthetic) return access;
  return {
    isError: mode === "unavailable",
    data: mode === "ready" ? {
      main, block: "1000", maxProxies: 7, dailyWindow: "7200", devices: [{ address, scope: null }],
    } : undefined,
  };
}
