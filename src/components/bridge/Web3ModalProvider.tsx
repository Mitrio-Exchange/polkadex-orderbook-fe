import { ReactNode } from "react";
import { createWeb3Modal } from "@web3modal/wagmi/react";
import { WagmiProvider } from "wagmi";

import { config, projectId, bridgeExecutionEnabled } from "@/config/wagmi";

// Initialise Web3Modal exactly once, and only when a projectId is configured. Guarded so
// a missing projectId or an init failure can never crash app boot.
if (bridgeExecutionEnabled && typeof window !== "undefined") {
  try {
    createWeb3Modal({ wagmiConfig: config, projectId, enableAnalytics: false });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("Web3Modal init skipped:", e);
  }
}

/** Wraps the bridge screen so wagmi hooks (useAccount, useWeb3Modal) have context. */
export function BridgeWalletProvider({ children }: { children: ReactNode }) {
  return <WagmiProvider config={config}>{children}</WagmiProvider>;
}
