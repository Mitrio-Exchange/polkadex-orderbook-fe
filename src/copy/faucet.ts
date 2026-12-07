import { TERMS } from "./terms";

export const FAUCET = {
  intro: "These coins have no value. Use them only on test networks.",
  unavailable: "Test coins are off on this network",
  routes: (network: string) => `Test coins only work on test networks. Check the bridge for routes to ${network}.`,
  bridgeRoutes: "Check bridge routes",
  chooseCoin: "Choose a coin",
  details: "View this transfer",
  addToTrade: TERMS.addFunds,
  bridgeTo: (network: string) => `Bridge it to ${network}`,
  walletHint: "This address comes from your wallet. You can paste a different one.",
} as const;
