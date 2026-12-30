import { TERMS } from "./terms";

export const HELP = {
  title: "Help",
  entry: "Help with this page",
  search: "Search help",
  all: "Show all topics",
  noMatch: "No topics match. Try a coin, a task, or a shorter word.",
  restore: "Restore a trading key",
  review: "Review support details",
  preview: "Details to share",
  support: "Support details",
  topic: "Help topic",
  general: "General help",
  site: "Site type",
  web: "Website",
  ipfs: "IPFS copy",
  connection: "Browser connection",
  online: "Online",
  offline: "Offline",
  exact: "Exact text to copy",
  copying: "Copying details...",
  privacy: "Check the help topic, site type and browser connection before you share.",
  copy: "Copy these details",
  copied: "Details copied.",
  copyFailed: "You can still copy this text by hand.",
  home: "Back to Home",
} as const;

export const HELP_TOPICS = {
  legacy: {
    title: "Where do I go from ocex?",
    body: "The old ocex app has closed. Use the current orderbook. Check the network before you connect your wallet.",
    action: "Go to the new site",
  },
  risks: {
    title: "What could I lose on mainnet?",
    body: "Mainnet uses real coins. Prices can move, fees may apply and a transfer can take time.",
    action: "Read about trading risks",
  },
  privacy: {
    title: "What goes into an error report?",
    body: "On mainnet, a report can include the error type, time and report ID. Your wallet address stays out of the report.",
    action: "Read about privacy",
  },
  terms: {
    title: "Who can use the live exchange?",
    body: "The terms explain who can trade and which rules apply to people and firms.",
    action: "Read the terms",
  },
  setup: {
    title: "Set up a wallet",
    body: "Connect the wallet that holds your coins. On a phone, open this site in your wallet browser.",
    action: "Open wallet setup",
  },
  permissions: {
    title: "Choose what this device can do",
    body: `Check the coins, trade limits and end date before you let this device trade. Use ${TERMS.thisDevice} to review or remove its access.`,
    action: TERMS.thisDevice,
  },
  add: {
    title: "Add coins to trade",
    body: "Choose coins from your wallet and check the fee. Wait until the coins show as ready to trade.",
    action: TERMS.addFunds,
  },
  funds: {
    title: "Coins held for trades",
    body: "Coins held for waiting trades cannot fund a new trade. Check which trades are still open before you spend or send those coins.",
    action: `Open ${TERMS.funds}`,
  },
  limits: {
    title: "Set a price limit",
    body: "For a buy, choose the most you will pay per coin. For a sale, choose the least you will take. Your trade may wait if that price is out of reach.",
    action: "Find a market",
  },
  waits: {
    title: "Check a waiting trade",
    body: `Check ${TERMS.history} to see how much traded and how much still waits. If you lost the reply, check the first trade before placing another.`,
    action: `Open ${TERMS.history}`,
  },
  send: {
    title: "Send coins to your wallet",
    body: `Check the coin, amount, wallet and fee before you send. Check ${TERMS.history} to see if the coins reached your wallet.`,
    action: TERMS.sendToWallet,
  },
  bridge: {
    title: "Move coins from a second network",
    body: "Check both networks and the fee before you send. Check that the coins arrived in your wallet before you add them to trade.",
    action: "Open the bridge",
  },
  recovery: {
    title: "Get your keys or coins back",
    body: "Use your backup file and its password to restore your trading key. If trading is down, check whether you can take coins out directly.",
    action: "Check if I can take coins out",
  },
} as const;
