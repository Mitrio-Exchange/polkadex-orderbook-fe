/**
 * The words around every page: top bar, account menu, mobile drawer and the
 * connect prompt pages show before a wallet is connected (docs/UX.md 1).
 *
 * The navigation labels themselves are TERMS (lib/routes/nav.ts).
 */
import { TERMS } from "./terms";

export const SHELL = {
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
