/**
 * The words around every page: top bar, account menu, mobile drawer and the
 * connect prompt pages show before a wallet is connected (docs/UX.md 1).
 *
 * The navigation labels themselves are TERMS (lib/routes/nav.ts).
 */
import { TERMS } from "./terms";

const checkHistory = `Check the ${TERMS.funds} page. Open ${TERMS.history} before you try again. Do not try again if you are unsure what went through.`;
const reloadNotice = "This reloads the page.";

export const SHELL = {
  connectionLabels: {
    connected: "Connected",
    connecting: "Connecting",
    unavailable: "No connection",
  },
  connectionWarning: (name: string) =>
    `No connection to the ${name} network. Prices may be out of date. ` +
    `Wait to place a new trade. ${TERMS.waiting} trades may still go through. Check your connection. ${checkHistory}`,
  reloadNotice,
  checkHistory,
  noVerifiedChain: "We could not check either link to the network.",
  helpLink: "Get help",
  runtimeChanged: "The network has changed.",
  runtimeReview: `Reload the page. Check ${TERMS.history} before you try a trade or transfer again.`,
  reloadPage: "Reload the page",
  checkNodes: "Check both links again",
  reconnectInfo: `${reloadNotice} ${checkHistory}`,
  openingExchange: "Opening the exchange.",
  statusUnknown: "We could not check the service. Try again soon.",
  serviceIncidents: {
    site: "The site may be down.",
    gateway: "Trading is down.",
    rpc: "The link to the network is down.",
    indexer: "Older trades may be late. You may still see new trades.",
    rateLimits: "Some requests are being limited. Wait before trying again.",
    sponsor: "Help with setup fees may be on hold.",
  },
  unavailable: "This app is closed for maintenance",
  panelFailed: (label: string) => `${label} could not load.`,
  loadFailed: "This could not load.",
  reportPanel: "The rest of the app is still working. If this happens again, share the message below.",
  markAllRead: "Mark all notices as read",
  priceColors: "Price rise and fall colors",
  backToMarkets: `Back to ${TERMS.markets}`,
  marketsIntro: (exchange: string, network: string) =>
    `Browse pairs on ${exchange}. You hold the keys to your wallet on ${network}.`,
  /** The logo link, for screen readers. The name comes from BRAND. */
  home: (name: string) => `${name} home`,
  testTokens: TERMS.testCoins,
  addFunds: TERMS.addFunds,
  /** The account menu button, for screen readers: on a phone it shows no address. */
  wallet: (address: string) => `Your wallet ${address}`,
  connect: TERMS.connectWallet,
  thisDevice: TERMS.thisDevice,
  settings: "Settings",
  disconnect: "Disconnect",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  connectTitle: "Connect your wallet to go on",
  connectDetail: "Your funds and history show here once you connect.",
  connectPrompt: "Connect your wallet to see your funds and trade. Prices below are live either way.",
} as const;
