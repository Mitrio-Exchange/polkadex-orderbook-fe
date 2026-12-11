import { COLLECT } from "./collect";
import { SEND_TO_WALLET } from "./sendToWallet";
import { TERMS } from "./terms";

export const TRANSFER_PROGRESS = {
  preparing: "Getting ready to move your coins...",
  wallet: "Check this transfer in your wallet.",
  network: "Waiting for the network to confirm this transfer...",
  request: "Waiting for the exchange to answer...",
  title: "Transfer progress",
  finalized: "The network confirmed this transfer went through.",
  checking: "Checking with the exchange...",
  waiting: "The exchange has not reported this transfer yet. Check again in a moment.",
  applied: "The exchange reports this transfer was added.",
  reported: "This is the exchange's report. Check your funds before trading.",
  checkFailed: "We could not check the trading update. This does not mean the transfer failed.",
  check: "Check trading update",
  requested: "The exchange received your request. This does not mean the coins have reached your wallet.",
  /* Shown after a send to the wallet is received. */
  claim: COLLECT.afterSend,
  claimFallback: COLLECT.fallback,
  failed: `The network refused this transfer. A network fee may still apply. Check your wallet balance in ${TERMS.funds} and review the amount.`,
  refused: SEND_TO_WALLET.refused,
  unknown: `We could not confirm what happened. Check ${TERMS.history} before sending any more coins.`,
  noRepeat: "Do not send this transfer again based on this screen.",
  notReady: "The network settings are not ready. This transfer was not sent.",
  notSent: "This transfer was not sent. Check your wallet and the amount, then try again.",
  changed: "The wallet or page changed. This transfer was not sent.",
  afterReload: "After a reload, check the saved transfer for this wallet.",
  scope: "Keep this page open. These details are not saved after you leave or reload.",
  activity: `View ${TERMS.history}`,
  funds: `View ${TERMS.funds}`,
  again: "Back to transfer",
  reference: "Transfer reference",
  copy: "Copy transfer reference",
  copied: "Transfer reference copied",
  copyFailed: "Could not copy the reference. Select the text to copy it.",
  summary: (amount: string, coin: string) => `${amount} ${coin}`,
} as const;
