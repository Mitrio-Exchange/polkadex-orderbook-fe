/**
 * Sentences in the connect flow that sprint 1 corrected. The rest of the
 * flow's words move here with story A2.
 */
import { FUNDS } from "./funds";
import { TERMS } from "./terms";

export const CONNECT_WALLET = {
  restoreOtherKey: "Use secret words for a key from another browser",
  /*
    It said file and Google Drive import were in "the account menu", which has
    no such entry (review 2026-11-18, 3.1 C7). Backup files are imported on the
    trading accounts page (WALLET.accounts), linked from Funds as
    FUNDS.device ("This device and backups") since sprint 2. Google Drive
    backup is being removed (story D3).
  */
  backupFile: `Have a backup file? Open ${TERMS.funds} and choose ${FUNDS.device}.`,
  title: TERMS.connectWallet,
  detected: "Wallet found",
  backToAddresses: "Back to addresses",
  backToWallets: "Back to wallets",
  chooseAddress: "Choose an address",
  walletAddress: "Wallet address",
  getWallet: "Get a wallet",
  installStep: "Choose a wallet below and install it.",
  accountStep: "Follow the steps in your wallet to set it up.",
  returnStep: "Come back here and check for your wallet.",
  mobileStep: "Open this site in your wallet's browser, then connect.",
  mobileNote: `On the ${TERMS.simple} trade page, save your draft before you switch browsers. Review it there before you confirm.`,
  marketLink: "Market link for your wallet",
  copyMarket: "Copy the market link",
  marketCopied: "You can paste the market link now.",
  copyMarketByHand: "Press and hold the market link to copy it.",
  recheck: "I have one now",
  unavailable: "Open your wallet and check again.",
  snap: "Check that the MetaMask Polkadot Snap is on, then try again.",
  checkWallets: "Check wallets again",
  someMissing: "Some wallets are still not ready. Open your wallet and check again.",
  notFound: "No wallet found yet. Open your wallet, then check again.",
  shareAccount: "Open your wallet and share an address with this site.",
  selectionFailed: "We could not use this address. Try again or choose a different one.",
  checkAccounts: "Check wallet again",
  noSharedAccounts: "Your wallet has not shared an address yet.",
  chooseWallet: "Choose a wallet to see its addresses.",
  startTrading: "Start trading",
} as const;
