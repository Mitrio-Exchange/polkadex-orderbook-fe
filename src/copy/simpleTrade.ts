/**
 * Every sentence the Simple buy and sell shows (docs/UX.md 2.1, 2.2).
 *
 * Rules (docs/PRODUCT.md P9, P10; checked by copy.test.ts):
 *   - at most 15 words a sentence, short words, one idea
 *   - none of the words on the plain-language list (check.ts JARGON)
 *   - no promise the venue does not make (check.ts PROMISES)
 *
 * Amounts arrive already formatted for display. Coin names arrive as the
 * tickers the user sees.
 */
import { TERMS } from "./terms";

export const SIMPLE_TRADE = {
  chooseSide: "Buy or sell",
  buy: "Buy",
  sell: "Sell",
  youPay: "You pay",
  youSell: "You sell",
  youGet: "You get",
  fee: "Fee",
  max: "Max",
  youHave: (amount: string, coin: string) => `You have ${amount} ${coin}`,
  balanceUnknown: "We cannot see your balance yet.",
  about: (amount: string, coin: string) => `about ${amount} ${coin}`,
  feeLine: (amount: string, coin: string) => `Fee: about ${amount} ${coin}. It comes out of what you get.`,
  feeUnknown: "Fee: not known yet.",
  guardLine: (percent: string) =>
    `${TERMS.priceGuard[0].toUpperCase()}${TERMS.priceGuard.slice(1)}: we stop if the price moves more than ${percent}%.`,
  guardMore:
    "Prices can change while your order is on its way. If the price moves too far, we stop.",
  buyButton: (coin: string) => `Buy ${coin}`,
  sellButton: (coin: string) => `Sell ${coin}`,
  buying: (coin: string) => `Buying ${coin}...`,
  selling: (coin: string) => `Selling ${coin}...`,
  connect: TERMS.connectWallet,
  addFunds: TERMS.addFunds,
  advanced: TERMS.advancedView,
  onTheWay: (amount: string, coin: string) => `${amount} ${coin} is on the way to the exchange.`,
  waitForIt: "That covers this trade. Wait for it before you add more.",
  onTheWayUnknown: (coin: string) => `Some ${coin} may already be on the way. Check your funds before you add more.`,

  // At the amount field, before anything is sent.
  typeANumber: "Type a number, like 25 or 0.5.",
  gettingPrices: "Getting prices...",
  pricesUnavailable: "We could not get current prices.",
  retryPrices: "Retry prices",
  spendUpTo: (max: string, coin: string) => `You can spend up to ${max} ${coin}.`,
  sellUpTo: (max: string, coin: string) => `You can sell up to ${max} ${coin}.`,
  smallestBuy: (min: string, coin: string) => `The smallest buy is ${min} ${coin}.`,
  smallestSale: (min: string, coin: string) => `The smallest sale is ${min} ${coin}.`,
  nobodySelling: (coin: string) => `Nobody is selling ${coin} right now. Try again soon.`,
  nobodyBuying: (coin: string) => `Nobody is buying ${coin} right now. Try again soon.`,
  tooThinBuy: (coin: string) => `Not enough ${coin} is for sale at a fair price right now.`,
  tooThinSell: (coin: string) => `Not enough people want ${coin} at a fair price right now.`,
  readAs: (amount: string) => `We read this as ${amount}.`,
  canBuyOnly: (amount: string, coin: string) => `Right now you can buy about ${amount} ${coin} worth at a fair price.`,
  canSellOnly: (amount: string, coin: string) => `Right now you can sell ${amount} ${coin} at a fair price.`,
  buyThatMuch: (amount: string, coin: string) => `Buy ${amount} ${coin} worth`,
  sellThatMuch: (amount: string, coin: string) => `Sell ${amount} ${coin}`,
  crumb: (amount: string, coin: string) => `${amount} ${coin} is too small to sell. It stays in your funds.`,
  notTradable: "This market is closed right now.",

  // The review sheet.
  checkingFundedBalance: "Checking your trading funds...",
  fundedBalanceUnknown: "We could not check your trading funds.",
  fundedBalanceShort: "Your trading funds do not yet cover this trade.",
  fundedQuoteUnavailable: "This trade is not ready to review.",
  retryFundedBalance: "Check trading funds again",
  reviewBuy: (coin: string) => `Buy ${coin}?`,
  reviewSell: (coin: string) => `Sell ${coin}?`,
  neverMore: (amount: string, coin: string) => `Never more than ${amount} ${coin}.`,
  back: "Back",

  // The result.
  /* A trade is matched at once and settled with the next record the network accepts. No time is said. */
  confirmedLater: "The network confirms new trades a little later.",
  bought: (got: string, coin: string, paid: string, quote: string) => `You bought ${got} ${coin} for ${paid} ${quote}.`,
  sold: (sold: string, coin: string, got: string, quote: string) => `You sold ${sold} ${coin} for ${got} ${quote}.`,
  stoppedBuy: (quote: string) => `The price moved, so we stopped. The rest of your ${quote} is still yours.`,
  stoppedSell: (coin: string) => `The price moved, so we stopped. The rest of your ${coin} is still yours.`,
  noneBought: (quote: string) => `Nothing was bought. The price moved too much. Your ${quote} is still yours.`,
  noneSold: (coin: string) => `Nothing was sold. The price moved too much. Your ${coin} is still yours.`,
  failedBuy: "That did not work. Nothing was bought.",
  failedSell: "That did not work. Nothing was sold.",
  unknownResult: `We could not see what happened. Check ${TERMS.history} before you try again.`,
  viewHistory: `View ${TERMS.history}`,
  checkHistory: "Check both orders and trades. A missing row does not prove the trade failed.",
  unlockPurpose: "place this order",

  // Why it did not work, in plain words. Never the venue's own sentence (docs/UX.md 2.2).
  why: {
    paused: "New orders are paused for now. Your trade was not placed. Try again later.",
    stopped: "Trading has stopped for now. Please check back later.",
    /* The network recorded the stop. The exit page is linked beside the check of new trades. */
    halted: "This exchange has stopped. Your trade was not placed. Check back later.",
    recovering: "New orders are paused while the network checks its records. This can take a day or more.",
    busy: "Another tab sent an order at the same time. Try again.",
    tooMany: "You have too many waiting orders. Cancel some to place more.",
    insufficientFunds: "Check the amount and your trading balance.",
    zeroPrice: "Type a price above zero for this trade.",
    priceStep: "Use a price that fits the price step for this pair.",
    zeroAmount: "Type an amount above zero for this trade.",
    amountStep: "Use an amount that fits the amount step for this pair.",
    expired: "This order ran out of time. Check the end date before placing a new one.",
    tooSmall: "This order is too small. Try a bigger amount.",
    deviceLimit: "This device cannot trade that much right now.",
    marketClosed: "This pair is not open for trades. Choose another pair.",
    needDevice: "Confirm once in your wallet to use this device.",
    unlock: "Unlock this device to trade.",
    slowDown: "Too many tries. Wait a moment and try again.",
    other: "Check your order details before you try again.",
  },
  done: TERMS.done,
  tryAgain: "Try again",
} as const;
