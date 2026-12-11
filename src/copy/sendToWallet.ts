import { COLLECT } from "./collect";

export const SEND_TO_WALLET = {
  connect: "Connect your wallet to send coins to it",
  order: "Coins go to your wallet first. From there you can move them to another network.",
  sharedName: "More than one coin has this name. Choose the coin by its ID.",
  namedCoin: (ticker: string, id: string) => `${ticker} (${id})`,
  destination: "Goes to your wallet",
  /* The same sentences the send form shows (COLLECT.afterSend, COLLECT.fallback). */
  collect: COLLECT.afterSend,
  collectFallback: COLLECT.fallback,
} as const;
