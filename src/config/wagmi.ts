import { defaultWagmiConfig } from "@web3modal/wagmi/react/config";
import { mainnet, sepolia } from "wagmi/chains";
import type { Chain } from "viem";

import { bridgeContractSet, SUPPORTED_EVM_CHAIN_IDS } from "@/config/bridge";
import { activeNetwork } from "./activeNetwork";
import { BRAND } from "./brand";
import { WALLET_AUTH_POLICY } from "./walletAuthPolicy";
import { bridgeProjectId, walletMetadataUrl } from "./walletMetadata";

/**
 * EVM wallet config for the Hyperbridge execution layer.
 *
 * `PROJECT_ID` in the env (the Reown / WalletConnect project id) turns the
 * bridge's on-chain execution ON. Without it, the app still boots normally and
 * the Bridge screen falls back to the config-only preview - nothing throws at
 * module load.
 *
 * Both values below were wrong in every build until 2026-09-29; the reasons are
 * in walletMetadata.ts, where the decisions now live and are tested.
 */
export const projectId = bridgeProjectId(import.meta.env.VITE_PROJECT_ID);

export const bridgeExecutionEnabled = (activeNetwork.network === "testnet" || bridgeContractSet) && projectId.length > 0;

const metadata = {
  name: BRAND.bridgeAppName,
  description: "Cross-chain bridge powered by Hyperbridge",
  // The page's own origin, never a configured one: see walletMetadata.ts.
  url: walletMetadataUrl(typeof window !== "undefined" ? window.location.origin : null),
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
  // Opt OUT of the email and social auth connector. Without this key the
  // library builds a WalletConnect-hosted iframe on every page - see
  // walletAuthPolicy.ts for what it constructs and why both halves matter.
  auth: {
    email: WALLET_AUTH_POLICY.email,
    // Spread into a fresh mutable array: the library's type wants
    // `SocialProvider[]`, while the policy is `as const` so a stray push there
    // cannot silently re-enable seven providers.
    socials: [...WALLET_AUTH_POLICY.socials],
  },
  chains,
  projectId: bridgeExecutionEnabled ? projectId : "00000000000000000000000000000000",
  metadata,
  ssr: false,
  enableWalletConnect: bridgeExecutionEnabled,
  enableInjected: true,
  enableEIP6963: true,
  enableCoinbase: true,
});
