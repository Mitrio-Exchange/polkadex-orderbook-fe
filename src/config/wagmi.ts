import { defaultWagmiConfig } from "@web3modal/wagmi/react/config";
import { mainnet, sepolia } from "wagmi/chains";
import type { Chain } from "viem";

import { SUPPORTED_EVM_CHAIN_IDS } from "@/config/bridge";
import { BRAND } from "./brand";

/**
 * EVM wallet config for the Hyperbridge execution layer.
 *
 * Set VITE_WALLETCONNECT_PROJECT_ID (from https://cloud.walletconnect.com) to turn the
 * bridge's on-chain execution ON. Without it, the app still boots normally and the
 * Bridge screen falls back to the config-only preview - nothing throws at module load.
 */
export const projectId = ((import.meta as unknown as { env: Record<string, string | undefined> })
  .env.VITE_WALLETCONNECT_PROJECT_ID ?? "") as string;

export const bridgeExecutionEnabled = projectId.length > 0;

const appUrl =
  ((import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_APP_URL ??
    `https://${BRAND.domain}`) as string;

const metadata = {
  name: BRAND.bridgeAppName,
  description: "Cross-chain bridge powered by Hyperbridge",
  url: appUrl,
  icons: ["https://avatars.githubusercontent.com/u/37784886"],
};

const WAGMI_CHAIN_MAP: Record<number, Chain> = { 1: mainnet, 11155111: sepolia };
const chains = SUPPORTED_EVM_CHAIN_IDS.map((id) => WAGMI_CHAIN_MAP[id]).filter(
  Boolean,
) as [Chain, ...Chain[]];

// defaultWagmiConfig requires a non-empty projectId to construct. When WalletConnect is
// off we pass a placeholder and disable WC, keeping injected/Coinbase connectors so the
// config object is always valid and WagmiProvider can mount.
export const config = defaultWagmiConfig({
  chains,
  projectId: bridgeExecutionEnabled ? projectId : "00000000000000000000000000000000",
  metadata,
  ssr: false,
  enableWalletConnect: bridgeExecutionEnabled,
  enableInjected: true,
  enableEIP6963: true,
  enableCoinbase: true,
});
