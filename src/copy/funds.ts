import { TERMS } from "./terms";

const HIDE_ZERO = "Hide zero balances";

export const FUNDS = {
  title: TERMS.funds,
  walletStale: "Your wallet balance is out of date.",
  exchangeStale: "Your exchange balance is out of date.",
  subtitle: "Your coins on the exchange and in your wallet.",
  connect: "Connect your wallet to see your funds",
  inWallet: TERMS.inWallet,
  ready: TERMS.readyToTrade,
  addFunds: TERMS.addFunds,
  sendToWallet: TERMS.sendToWallet,
  trade: TERMS.trade,
  history: TERMS.history,
  device: `${TERMS.thisDevice} and backups`,
  coins: "Coins",
  coin: "Coin",
  inWaitingTrades: TERMS.inWaitingTrades,
  hideZero: HIDE_ZERO,
  empty: `No coins yet. Choose ${TERMS.addFunds} to start.`,
  allZero: `Each amount shown is zero. Untick "${HIDE_ZERO}" to see the coins.`,
  walletScope: "The wallet amount can leave out locked coins.",
  total: "Exchange total",
  add: "Add",
  addCoin: (coin: string) => `Add ${coin}`,
  checkingCoins: "Checking coins...",
  failedBalances: "Could not read your balances.",
  failedCoins: "Could not read the coin list.",
  checking: "Checking...",
  failed: "Could not read",
  stale: "Out of date",
  noDevice: "Set up this device to see your exchange balance.",
  partial: "We could not read each part. The total is not complete.",
  /* The Trade screen's balances tab points here. */
  onePage: "Your coins and what is ready to trade are on one page.",
  open: `Open ${TERMS.funds}`,
} as const;
