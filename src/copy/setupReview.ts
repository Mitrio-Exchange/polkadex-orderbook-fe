import { DEVICE_REMOVAL } from "./deviceRemoval";
import { FUNDS } from "./funds";
/**
 * The one setup screen (story A3), the done screen after it, and adding a key
 * from a recovery phrase (story D1). Sprint 4.
 *
 * Plain words only: this deck is not on the jargon allow list, so it never says
 * chain, node, sponsor, sign, account or deposit.
 *
 * What is true about the key, and why each sentence may say it (P9):
 *   - "It can never send coins out": the device key is a proxy; the pallet lets
 *     only the wallet withdraw (PRODUCT.md D7, docs/ARCHITECTURE.md section 8).
 *   - The key is kept in this browser with no password until the person locks it
 *     (decision K1; copy/keyLock.ts). Nothing here says it is locked, encrypted or
 *     protected.
 *   - "We pay for this setup. You do not pay a fee.": only in sponsored mode,
 *     where the wallet confirms a message and the venue's sponsor sends the
 *     setup (decision D8). Never shown for the wallet-paid path.
 *   - "Losing this key does not lose your funds": the key can trade but not
 *     withdraw, so funds stay under the wallet's control. No word "safe".
 */
import { TERMS } from "./terms";

export const SETUP_REVIEW = {
  title: `Set up ${TERMS.thisDevice.toLowerCase()}`,
  intro: "Check what this device can do. Then confirm in your wallet.",
  markets: (quote: string) => `This device can trade the ${quote} markets listed today.`,
  laterMarkets: "Markets added later are not part of this setup.",
  perTrade: (amount: string, quote: string) => `Each trade can be up to ${amount} ${quote}.`,
  rolling: (amount: string, quote: string, hours: string) =>
    `All its trades together can reach ${amount} ${quote} in about ${hours} hours.`,
  rollingNoClock: (amount: string, quote: string) =>
    `All its trades together can reach ${amount} ${quote} in each time window.`,
  lifetime: (days: string) => `It works for about ${days} days. Then you set it up again.`,
  lifetimeNoClock: "It works for 90 time windows. We could not check how long that is.",
  noSend: "It can never send coins out. Only your wallet can do that.",
  risk: "Trades can still lose money.",
  wePay: "We pay for this setup. You do not pay a fee.",
  walletPays: (fee: string, symbol: string) => `Your wallet pays a network fee of about ${fee} ${symbol}.`,
  held: (amount: string, symbol: string) => `Your wallet also holds ${amount} ${symbol} aside for this setup.`,
  twoAsks: "Your wallet may ask twice if this network needs two steps.",
  feeChecking: "Checking the network fee...",
  feeFailed: "We could not check the network fee. Try again.",
  tryAgain: "Try again",
  confirm: TERMS.confirmInWallet,
  changeLimits: "Change limits",
  marketList: "Markets",
  quoteLabel: "Markets priced in",
  noMarkets: "No markets are open here yet. Try again later.",
  unknownQuote: "We do not know which coin this market uses. Choose one under Change limits.",
  tooMany: "This coin has more markets than one setup can hold. We cannot set it up yet.",

  /* The done screen. No recovery phrase is shown (review 2026-11-18, 3.2 S3). */
  backupTitle: "Save a backup file",
  download: DEVICE_REMOVAL.downloadBackup,
  backupWhy: "A backup file lets you use this device's key in another browser.",
  lost: "If this browser's data is cleared, you set up this device again.",
  fundsStay: "Losing this key does not lose your funds. Your wallet still controls them.",
  startTrading: "Start trading",
  backupMissing: "This device's key is not in this browser, so there is nothing to save.",
  later: `${TERMS.addFunds} later`,

  /* Adding a key from its recovery phrase, called its secret words on screen (review 2026-11-18, 3.2 S6). */
  importTitle: "Use a key from its secret words",
  advanced: "More ways to add a key",
  importIntro: "Type the 12 or 24 words of a key you set up before.",
  dropsLock: "This key is here already, with a lock. Adding it again removes the lock.",
  phrase: "Secret words",
  checkKey: "Check this key",
  shortPhrase: "Type all 12 or 24 words, with a space between each.",
  badPhrase: "These words do not make a key. Check them and try again.",
  checkingKey: "Checking this key's limits...",
  knownLimits: "These are this key's limits now.",
  noWallet: "No wallet is chosen yet, so we cannot read this key's limits.",
  readFailed: "We could not read this key's limits. You can try again later.",
  notLinked: "This key is not linked to the wallet you chose. Its limits are not known.",
  acceptUnknown: "I know its limits are not known. Use it anyway.",
  unlimited: "This key has no limits. It can trade any amount on any market, with no end date.",
  acceptUnlimited: "I know this key has no limits. Use it anyway.",
  importAfterWallet: "Choose your wallet first. Then type the words.",
  useKey: "Use this key",
  importName: "Added key",
  added: "Key added to this browser.",
  checkUnavailable: "We could not check this key. Nothing was saved. Try again when your wallet is ready.",
  wrongWallet: "This key is not linked to this wallet. Go back and choose the wallet you used to set it up.",
  addFailed: `We could not confirm whether the key was added. Open ${TERMS.funds} and check ${FUNDS.device} before you try again.`,

  /* The key chooser, shown only when a key exists (story A3). */
  deviceKey: "Device key",
  keyElsewhere: `If you set up this key in another browser, save a backup file there. To restore it here, open ${TERMS.funds} and choose ${FUNDS.device}.`,
  keyNotReady: "This key cannot trade here yet. Choose another key or set up a new one.",
  chooseIntro: "Pick a key for this device, or set up a new one.",
} as const;
