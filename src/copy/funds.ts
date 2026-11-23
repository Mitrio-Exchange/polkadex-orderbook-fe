/**
 * The Funds page (`/wallet`) while it still shows two panels.
 *
 * Story A7 (sprint 9) makes it one balance per coin. Until then the panels use
 * the plain names from docs/UX.md: "In your wallet" and "Ready to trade",
 * never funding or trading account (PRODUCT.md P1).
 */
import { TERMS } from "./terms";

const HIDE_ZERO = "Hide zero balances";

export const FUNDS = {
  title: TERMS.funds,
  subtitle: "What you own: coins in your wallet and coins ready to trade.",
  connect: "Connect your wallet to see your funds",
  inWallet: TERMS.inWallet,
  inWalletDetail: "Add them to trade with them.",
  ready: TERMS.readyToTrade,
  readyDetail: "You can trade these now.",
  addFunds: TERMS.addFunds,
  sendToWallet: TERMS.sendToWallet,
  trade: TERMS.trade,
  /** The button between the panels, straight to the form. */
  move: TERMS.addFunds,
  history: TERMS.history,
  device: `${TERMS.thisDevice} and backups`,
  coins: "Coins",
  coin: "Coin",
  inWaitingTrades: TERMS.inWaitingTrades,
  hideZero: HIDE_ZERO,
  empty: `No coins yet. Choose ${TERMS.addFunds} to start.`,
  allZero: `You have zero of each coin. Untick "${HIDE_ZERO}" to see them.`,
  partial: "We could not read some balances, so this total is not complete.",
  /* In place of a total: coins without prices have no sum, and this is known, not unknown. */
  mixed: "This holds more than one coin. Each is listed below.",
  /* The Trade screen's balances tab points here. */
  onePage: "Your coins and what is ready to trade are on one page.",
  open: `Open ${TERMS.funds}`,
} as const;
