/**
 * The page that moves coins between the wallet and the exchange
 * (`/wallet/transfer`). Add funds lands here, and so does Send to wallet.
 *
 * It was called Transfer, with a "Funding to Trading" switch and an "Asset"
 * field (review 2026-11-18, 2.2 stuck point 8). The page now takes its name
 * from the direction, in TERMS. The flows themselves change in sprints 6 and 8.
 */
import { TERMS } from "./terms";

export const MOVE_FUNDS = {
  addTitle: TERMS.addFunds,
  addSubtitle: "Move coins from your wallet so they are ready to trade.",
  sendTitle: TERMS.sendToWallet,
  sendSubtitle: "Move coins you are not trading back to your wallet.",
  connect: "Connect your wallet to move coins",
  /** The direction switch: the same words as everywhere else. */
  toTrading: TERMS.addFunds,
  toWallet: TERMS.sendToWallet,
  /** The button. Both directions open the wallet (docs/UX.md 3.2, 3.3). */
  confirm: TERMS.confirmInWallet,
  from: "From",
  to: "To",
  inWallet: TERMS.inWallet,
  ready: TERMS.readyToTrade,
  coin: "Coin",
  amount: "Amount",
  entered: "Amount entered",
  max: "Max",
  chooseCoin: "Choose a coin to move.",
  haveInWallet: (amount: string) => `You have ${amount} for this move.`,
  haveReady: (amount: string) => `You have ${amount} ready to trade.`,
  walletFirst: "Connect your wallet before you move coins.",
  sameNetwork: (chain: string) => `These moves stay on ${chain}.`,
  otherNetwork: "Move coins to or from another network",
} as const;
