import { TERMS } from "./terms";

export const BRIDGE = {
  title: "Bridge",
  fees: "Bridge fees",
  coin: "Coin",
  amount: "Amount",
  from: "From",
  to: "To",
  swap: "Swap direction",
  balance: "Balance",
  max: "Max",
  tiny: "This balance is too small for Max. Enter the amount by hand.",
  unread: "We could not check your balance. Check your wallet and try again.",
  missingRoute: "We could not check this coin on the source network. Choose another coin or check again later.",
  precision: (places: number) => `Use at most ${places} decimal places for this coin.`,
  empty: (coin: string) => `You have no ${coin} here. Choose another coin or add more to your wallet.`,
  feeShort: (fee: string, held: string) =>
    `The network fee is about ${fee}. You have ${held}. Add more to your wallet for the fee.`,
  noSpare: (fee: string, held: string) =>
    `The network fee comes from this same balance. You have ${held} and need about ${fee} for fees. Add more to your wallet.`,
  receive: "You receive",
  below: (limit: string) => `less than ${limit}`,
  extraNeeded: (amount: string, coin: string) => `You need ${amount} ${coin} more.`,
  walletPayer: "Paid from your wallet",
  amountPayer: "Taken from the amount",
  networkPayer: (network: string) => `Paid on ${network}`,
  sourceFee: (coin: string) => `Network fee in ${coin}`,
  feeReview: "Check the fee in your wallet before you confirm.",
  bridgeFee: (percent: string) => `Bridge fee (${percent}%)`,
  networkFee: (network: string) => `${network} network fee`,
  convertedFee: "This fee comes from the coins you send.",
  emptyFeeWallet: (network: string, coin: string) =>
    `${network} charges this in ${coin}. You do not hold any yet.`,
  conversion: (network: string, coin: string, needed: number) =>
    `${network} charges network fees in ${coin}. We swap some of the coins you send for about ${needed} ${coin}. There is nothing to do.`,
  needFeeCoin: (network: string, coin: string, needed: number, asset: string) =>
    `${network} charges fees in ${coin}, but you hold none. You need about ${needed} ${coin}. ` +
    `Sending ${asset} will not produce it. Send ${coin} to your ${network} address from another wallet.`,
  tradeNeed: (coin: string, amount: string | null) =>
    amount ? `Your trade needs another ${amount} ${coin}.` : `Your trade needs ${coin}.`,
  checkCoin: "Check that the route delivers this coin to your wallet. Allow for fees when choosing how much to send.",
  walletFee: "Your wallet shows this fee.",
  extraFee: (coin: string) => `Your wallet also pays a network fee in ${coin}. The amount above leaves it out.`,
  mainnetUnavailable: "You can't use the bridge on mainnet yet.",
  subtitle: "Move coins between two networks.",
  preview: "Preview only. You can check the route and fees here. Sending is turned off.",
  connectMain: (network: string) => `Connect your ${network} wallet to send coins.`,
  connectOther: (network: string) => `${TERMS.connectWallet} on ${network}`,
  linked: "Linked wallet",
  switchNetwork: (network: string) => `Switch to ${network}`,
  toNetwork: (network: string) => `To ${network}`,
  maxUnknown: (coin: string, network: string) =>
    `Keep some ${coin} for fees on ${network}. We cannot tell how much, so Max is off.`,
  partialFee: (coin: string) => `You have some ${coin}. This wallet needs more for fees.`,
  topUp: (coin: string, network: string) => `Move more ${coin} to your ${network} wallet before you send.`,
  pending: "Waiting for your wallet and the network...",
  gasUnknown: "Check your wallet balance for network fees.",
  send: (coin: string) => `Send ${coin}`,
  amountNeeded: "Enter an amount",
  sent: (network: string) => `Request sent on ${network}.`,
  inbound: (network: string) =>
    `Check your ${network} wallet for the coins. Once they arrive, use ${TERMS.addFunds} to trade.`,
  outbound: (network: string) => `Check your ${network} wallet for the coins.`,
  declined: "Your wallet turned down this request.",
  afterDecline: "Check recent sends in your wallet before you try again.",
  unknown: "We could not check if the coins were sent.",
  afterUnknown: "Check recent sends in your wallet before you send again.",
};
