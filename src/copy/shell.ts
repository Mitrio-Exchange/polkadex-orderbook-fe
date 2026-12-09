/**
 * The words around every page: top bar, account menu, mobile drawer and the
 * connect prompt pages show before a wallet is connected (docs/UX.md 1).
 *
 * The navigation labels themselves are TERMS (lib/routes/nav.ts).
 */
import { TERMS } from "./terms";

export const SHELL = {
  checkNodes: "Check both nodes again",
  reconnectInfo: "This reloads the page. Check Activity for waiting requests.",
  openingExchange: "Opening the exchange.",
  statusUnknown: "Service status is unavailable. Check again shortly.",
  serviceIncidents: {
    site: "The exchange website is interrupted.",
    gateway: "Trading is interrupted. Check Activity before trying a trade again.",
    rpc: "The chain connection is interrupted. Check Activity before sending again.",
    indexer: "Older history may be delayed. Recent trades may still appear.",
    rateLimits: "Some requests are being limited. Wait before trying again.",
    sponsor: "Sponsored account setup may be unavailable.",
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
  testTokens: "Test tokens",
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
