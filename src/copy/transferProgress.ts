import { COLLECT } from "./collect";
import { SEND_TO_WALLET } from "./sendToWallet";
import { TERMS } from "./terms";

const copyDenied = "Not copied.";
const copyHelp = "Select the reference above to copy it.";

export const TRANSFER_PROGRESS = {
  preparing: "Getting ready to move your coins...",
  wallet: "Check this transfer in your wallet.",
  network: "Waiting for the network to confirm this transfer...",
  request: "Waiting for the exchange to answer...",
  title: "Transfer progress",
  finalized: "The network confirmed this transfer went through.",
  checking: "Checking with the exchange...",
  waiting: `The exchange has not reported this transfer yet. Check ${TERMS.history} in a moment. Do not send it again.`,
  applied: "The exchange reports it has caught up.",
  reported: `This does not confirm your trading balance. Check it in ${TERMS.funds} before trading.`,
  checkFailed: `We could not check the trading update. This does not mean the transfer failed. Check ${TERMS.history}. Do not send it again.`,
  checkContext: `Use the same wallet and network to check ${TERMS.history}. Do not send this transfer again.`,
  check: "Check trading update",
  requested: "The exchange received your request. This does not mean the coins have reached your wallet.",
  /* Shown after a send to the wallet is received. */
  claim: COLLECT.afterSend,
  claimFallback: COLLECT.fallback,
  failed: `The network refused this transfer. A network fee may still apply. Check your wallet balance in ${TERMS.funds} and review the amount.`,
  /* Refusals the network names. The amount is right, so none of them sends the user to it. */
  why: {
    halted: "The exchange has stopped, so it takes no new coins. Your coins stayed in your wallet. A network fee may still apply.",
    full: "The exchange cannot hold more of this coin right now. Your coins stayed in your wallet. A network fee may still apply.",
    waiting: "Too many of your transfers of this coin still wait. Your coins stayed in your wallet. Try again in a while. A network fee may still apply.",
    closed: "The exchange does not take this coin right now. Your coins stayed in your wallet. A network fee may still apply.",
  },
  refused: SEND_TO_WALLET.refused,
  sendsClosed: SEND_TO_WALLET.closed,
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
  copied: "Reference copied",
  copyDenied,
  copyHelp,
  copyFailed: `${copyDenied} ${copyHelp}`,
  summary: (amount: string, coin: string) => `${amount} ${coin}`,
} as const;
