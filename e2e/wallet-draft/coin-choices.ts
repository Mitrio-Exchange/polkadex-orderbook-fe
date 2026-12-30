import { bridgeExecutionEnabled } from "../../src/config/wagmi";
import { getRouteSupportedTokens as supported, SEPOLIA_PDEX_TOKENS } from "../../src/config/bridge";

export { BRIDGE_CHAINS, EVM_NETWORK, RELAYER_FEE } from "../../src/config/bridge";

// Test the native picker with sample assets only in the read-only browser preview.
export function getRouteSupportedTokens(source: string, destination: string) {
  if (!bridgeExecutionEnabled && new URLSearchParams(location.search).get("coinChoices") === "1") {
    return SEPOLIA_PDEX_TOKENS.filter(token => ["weth", "usdc", "usdt", "wsteth"].includes(token.id));
  }
  return supported(source, destination);
}
