import { COLLECT } from "./collect";
import { TERMS, inSentence } from "./terms";

const retryRead = "Read saved sends again";
const checkSend = `Check ${TERMS.history}. Do not send these coins again.`;

export const SEND_TO_WALLET = {
  connect: "Connect your wallet to send coins to it",
  order: "Coins go to your wallet first. From there you can move them to another network.",
  sharedName: "More than one coin has this name. Choose the coin by its ID.",
  namedCoin: (ticker: string, id: string) => `${ticker} (${id})`,
  saved: "Sends saved on this device",
  savedHere: `Open ${TERMS.sendToWallet} on this device to see your saved request.`,
  requestNumber: (n: number) => `Request ${n}`,
  exchangeRecord: (n: number) => `Exchange record ${n}`,
  pending: `We have no clear reply. ${checkSend}`,
  received: `The exchange got your request. The network sends the coins to your wallet. You do not need to ${inSentence(TERMS.collect)} them. Check your wallet, or see the progress in ${TERMS.history}.`,
  refused: `The exchange said no to this request. Check the amount and your balance in ${TERMS.funds}.`,
  /* The exchange took no new sends: never blame the amount or the balance, and name no cause. */
  closedBefore: "The exchange takes no new sends right now. Nothing was sent. Try again later.",
  stoppedBefore: "The exchange has stopped. It takes no new sends. Nothing was sent.",
  closed: "The exchange took no new sends at that moment. This request was not used. Your coins stayed where they were. Try again later.",
  oldNumber: "This try had an old request number. The exchange did not use it.",
  checkFirst: `An earlier send of this coin has no clear reply. Check ${TERMS.history} and your wallet first. It may still arrive.`,
  checkedFirst: "I checked. Send this amount as well.",
  resetTitle: "If the list cannot be read",
  resetHelp: `You can start a new list on this device. First check ${TERMS.history} and your wallet for sends you made. The new list will not know about them.`,
  resetChecked: "I checked my earlier sends",
  reset: "Start a new list",
  resetDone: "A new list is ready on this device.",
  resetFailed: "We could not start a new list. This browser may not let this site save data.",
  readFailed: `We could not read your saved sends. Choose ${retryRead}. Do not send the same coins again.`,
  retryRead,
  amountError: "Use an amount above zero. Check this coin's smallest unit and size limit.",
  coinDetails: "We could not read this coin's details. Check again before sending it.",
  writeBefore: "This browser could not save your request. Your coins were not sent.",
  writeAfter: `This browser could not save the reply. ${checkSend}`,
  changed: `A send changed in another tab. Check your saved sends. ${checkSend}`,
  destination: "Goes to your wallet",
  /* The same sentences the send form shows (COLLECT.afterSend, COLLECT.fallback). */
  collect: COLLECT.afterSend,
  collectFallback: COLLECT.fallback,
} as const;
