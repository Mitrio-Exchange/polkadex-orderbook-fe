export const WALLET_REMAINDER = {
  title: "Left after this move",
  about: (amount: string, coin: string) => `About ${amount} ${coin}`,
  unknown: "Not known",
  estimate: "Based on your shown wallet balances. The network fee may change.",
  locked: (coin: string) => `Locked ${coin} is left out of this estimate.`,
  loading: "Reading the coins in your wallet...",
  failed: "We could not read your wallet balances.",
} as const;
