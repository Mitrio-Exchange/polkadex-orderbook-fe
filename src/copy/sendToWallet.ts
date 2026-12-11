import { COLLECT } from "./collect";

export const SEND_TO_WALLET = {
  connect: "Connect your wallet to send coins to it",
  order: "Coins go to your wallet first. From there you can move them to another network.",
  sharedName: "More than one coin has this name. Choose the coin by its ID.",
  namedCoin: (ticker: string, id: string) => `${ticker} (${id})`,
  saved: "Sends saved on this device",
  savedHere: "Open Send to wallet on this device to see your saved request.",
  requestNumber: (n: number) => `Request ${n}`,
  exchangeRecord: (n: number) => `Exchange record ${n}`,
  pending: "We have no clear reply. Check History before you send the same coins again.",
  received: "The exchange got your request. Check your wallet to see if the coins arrived.",
  refused: "The exchange said no to this request.",
  readFailed: "Your saved sends could not be read. Check this browser before trying again.",
  retryRead: "Read saved sends again",
  coinDetails: "We could not read this coin's details. Check again before sending it.",
  writeBefore: "This browser could not save your request. Your coins were not sent.",
  writeAfter: "This browser could not save the reply. Check History before trying again.",
  changed: "A send changed in another tab. Check your saved sends and try again.",
  destination: "Goes to your wallet",
  /* The same sentences the send form shows (COLLECT.afterSend, COLLECT.fallback). */
  collect: COLLECT.afterSend,
  collectFallback: COLLECT.fallback,
} as const;
