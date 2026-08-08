/**
 * The one place the product's name lives.
 *
 * WHY THIS EXISTS
 * The name is not final. It has already been DexiFi and Mitra Markets, and it
 * may change again before launch. Every time a product name is typed into a
 * component, a page title, a wallet-connect config or a deploy manifest, the
 * eventual rename becomes a grep-and-pray exercise across 226 files - and the
 * ones that get missed are always the low-traffic surfaces nobody rereads:
 * the WalletConnect modal, the browser tab on an error page, an aria-label.
 *
 * So: no component may contain a brand literal. Components read from here.
 * `scripts/check-brand.sh` fails the build if that rule is broken, and the
 * rename becomes a single-file edit that the type system verifies.
 *
 * WHAT IS AND IS NOT "BRAND"
 * The settlement chain is NOT the product brand. "Polkadex" is a factual
 * identifier - the chain this exchange settles on - and it stays true no matter
 * what the front end is called. It lives in CHAIN below, kept deliberately
 * separate, so a rebrand cannot accidentally rewrite a chain name and a chain
 * migration cannot accidentally rewrite the product name.
 */

/** Internal codename. Stable across rebrands; safe in logs and analytics. */
export const CODENAME = "MM" as const;

export const BRAND = {
  /** Full product name. Headers, titles, legal copy. */
  name: "Mitra Markets",

  /**
   * Short form for tight spaces - nav, mobile header, wallet modals.
   * Set equal to `name` if the brand has no short form; do not let callers
   * invent their own abbreviation.
   */
  shortName: "Mitra",

  /** Wordmark as rendered in the logo lockup. Usually equals `name`. */
  wordmark: "Mitra Markets",

  /**
   * The wordmark split for two-tone rendering in the logo.
   *
   * The old lockup hardcoded `Dexi<span accent>Fi</span>` - a split INSIDE a
   * single word, which no other name would survive. Expressing it as
   * lead + accent keeps the two-tone treatment while letting the next brand be
   * one word ({ lead: "", accent: "Name" }), two words, or unsplit
   * ({ lead: "Name", accent: "" }).
   */
  wordmarkLead: "Mitra",
  wordmarkAccent: "Markets",

  /** One-line descriptor. Meta description, empty states, share cards. */
  tagline: "Non-custodial cross-chain order-book exchange",

  /** Browser tab title. Kept as a template so pages can prefix themselves. */
  titleTemplate: (page?: string) =>
    page ? `${page} | Mitra Markets` : "Mitra Markets",

  /** Primary domain, no scheme. Used for canonical URLs and share metadata. */
  domain: "mitra.exchange",

  /**
   * Name shown inside third-party wallet UIs when we request a connection.
   * A user approving a signature sees THIS string, so it must be the name they
   * recognise from the site - a mismatch here reads as a phishing attempt.
   */
  walletAppName: "Mitra Markets",

  /** Name shown on bridge/transfer confirmations in external wallets. */
  bridgeAppName: "Mitra Markets Bridge",
} as const;

/**
 * The settlement chain. Not brand - fact.
 *
 * Display strings only. Endpoints, chain ids and state-machine ids belong in
 * the env layer and the bridge registry (ARCHITECTURE-LL section 5), never here
 * and never in a component, so that the mainnet cutover stays configuration
 * rather than surgery.
 */
export const CHAIN = {
  /** Human-readable chain name for copy: "your Polkadex balance". */
  name: "Polkadex",
  /** Native token symbol of the settlement chain. */
  nativeSymbol: "PDEX",
} as const;

export type Brand = typeof BRAND;
export type Chain = typeof CHAIN;
