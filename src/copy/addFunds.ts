import { TERMS, inSentence } from "./terms";

export const ADD_FUNDS = {
  title: TERMS.addFunds,
  subtitle: "Move coins from your wallet so they are ready to trade.",
  connect: `Connect your wallet to ${inSentence(TERMS.addFunds)}`,
  where: "Where are your coins now?",
  inWallet: "In this wallet",
  inWalletDetail: "Choose how much to make ready to trade.",
  otherWallet: "In another wallet",
  otherWalletDetail: (chain: string) => `Send coins on ${chain} to this wallet address.`,
  anotherNetwork: "On another network",
  anotherNetworkDetail: "Choose a supported network and coin on the next screen.",
  copyAddress: "Copy wallet address",
  copyFailed: "We could not copy the address. Select the address above and copy it by hand.",
  copied: "Wallet address copied",
  afterArrival: "When the coins arrive in your wallet, add them here.",
  toTrading: TERMS.addFunds,
  suggestion: (amount: string, coin: string) => `Your trade needs ${amount} more ${coin}.`,
  check: "This amount came from your trade. You can change it before confirming in your wallet.",
  notTrade: "Adding funds does not place a trade.",
  ignored: "The saved amount does not fit this wallet or network. Please enter it again.",
  halted: "The exchange has stopped, so you cannot add coins now. Nothing was sent.",
  chooseCoin: "Choose a coin. The one from your link is not listed here.",
  pickCoin: "Choose a coin",
  loadingCoin: "Reading coins...",
  emptyCoins: "No coins are listed.",
  missingTradeCoin: "Trade coin unavailable",
  retryCoins: "Read coins again",
  coinDetails: "We could not read this coin's details. Please try again when they load.",
  precise: "Check the amount. It must fit the coin's smallest unit and size limit.",
  tooMuch: (amount: string, coin: string) => `You can move up to ${amount} ${coin}. Keep the rest for wallet costs.`,
  feePending: "Checking the network fee. Please wait.",
  retryFee: "Check fee again",
  feeUnknown: "We could not check the fee. Leave some coins in your wallet for costs.",
  reserveUnknown: "We could not read how much your wallet must keep. Max is not ready.",
  balanceUnknown: "We could not read this balance. Check your wallet before you move coins.",
  noCoins: "You have none of this coin to move.",
  feeNeeded: (fee: string, coin: string) => `Keep about ${fee} ${coin} in your wallet for the network fee.`,
  reserveNeeded: (reserve: string, coin: string) => `Your wallet must keep ${reserve} ${coin} to stay open. Leave extra for the fee.`,
  feeEstimate: (fee: string, coin: string) => `Network fee: about ${fee} ${coin}. Your wallet pays this cost.`,
  walletChanged: "Choose the same wallet you used to view these funds.",
  /*
    Was "One is created the first time you trade", which is false: the trading
    key is set up in the connect flow (review 2026-11-18, 3.1 C6). Transfer
    shows it with a link to DEVICE_ACCESS.setup on the device page.
  */
  needsDevice: "This device is not set up to trade yet. Set it up first.",
  /* The wallet address is not known yet, so there is nothing to copy (3.4 U6). */
  addressUnknown: "We do not know your wallet address yet. Connect your wallet to see it.",
} as const;
