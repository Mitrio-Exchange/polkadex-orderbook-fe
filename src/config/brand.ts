/**
 * The one place the product's name lives.
 *
 * WHY THIS EXISTS
 * The name is not final. There have been three so far and there may be a
 * fourth. Every time a product name is typed into a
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

/*
  The name, once, so the title template cannot drift from it.

  It just did: the rename updated `name` and left `titleTemplate` returning the
  old string, so every browser tab would have said the previous brand. Caught by
  a test asserting the two agree, not by reading the file.
*/
const BRAND_NAME = "Polkadex Orderbook";

export const BRAND = {
  /** Full product name. Headers, titles, legal copy. */
  name: BRAND_NAME,

  /**
   * Short form for tight spaces - nav, mobile header, wallet modals.
   * Set equal to `name` if the brand has no short form; do not let callers
   * invent their own abbreviation.
   */
  shortName: "Orderbook",

  /** Wordmark as rendered in the logo lockup. Usually equals `name`. */
  wordmark: "Polkadex Orderbook",

  /**
   * The wordmark split for two-tone rendering in the logo.
   *
   * The old lockup hardcoded `Dexi<span accent>Fi</span>` - a split INSIDE a
   * single word, which no other name would survive. Expressing it as
   * lead + accent keeps the two-tone treatment while letting the next brand be
   * one word ({ lead: "", accent: "Name" }), two words, or unsplit
   * ({ lead: "Name", accent: "" }).
   */
  /*
    TWO WORDS, SPLIT AT THE WORD. The original Polkadex Orderbook lockup sets
    the product word apart from the house name, so the split falls between
    words, which is the case this field was designed for. The mark carries the
    accent (the pink core of the Polkadex mark); the wordmark stays in text
    colour apart from the product word.
  */
  wordmarkLead: "Polkadex",
  wordmarkAccent: "Orderbook",

  /** One-line descriptor. Meta description, empty states, share cards. */
  tagline: "Non-custodial cross-chain order-book exchange",

  /** Browser tab title. Kept as a template so pages can prefix themselves. */
  titleTemplate: (page?: string) =>
    page ? `${page} | ${BRAND_NAME}` : BRAND_NAME,

  /** Primary domain, no scheme. Used for canonical URLs and share metadata. */
  domain: "orderbook.polkadex.ee",

  /**
   * Name shown inside third-party wallet UIs when we request a connection.
   * A user approving a signature sees THIS string, so it must be the name they
   * recognise from the site - a mismatch here reads as a phishing attempt.
   */
  walletAppName: "Polkadex Orderbook",

  /** Name shown on bridge/transfer confirmations in external wallets. */
  bridgeAppName: "Polkadex Orderbook Bridge",
} as const;

/**
 * The settlement chain. Not brand - fact.
 *
 * Display strings only. Endpoints, chain ids and state-machine ids belong in
 * the env layer and the bridge registry (ARCHITECTURE-LL section 5), never here
 * and never in a component, so that the mainnet cutover stays configuration
 * rather than surgery.
 *
 * `nativeSymbol` and `nativeAssetId` are the OLD chain's native token, kept for
 * what still serves that chain: the bridge, the faucet, the chart's datafeed
 * and the legal copy. The venue's native token is not read from here: it is
 * identified by the venue's asset id and named by VENUE_NATIVE_SYMBOL
 * (src/config/venue.ts), and what an account must keep is the chain's own
 * constant.
 */
export const CHAIN = {
  /**
   * Human-readable chain name, for copy: "your Aksum Network balance".
   *
   * DISPLAY ONLY. Never sent anywhere.
   */
  name: "Aksum Network",

  /**
   * Native token symbol AS SHOWN TO THE USER.
   *
   * THIS IS NOT THE ASSET ID. The chain and the off-chain engine still identify
   * the native token as `PDEX`; the rename to Aksum Network is going out on the
   * front end first, so the app must DISPLAY the new symbol while continuing to
   * SEND the old id.
   *
   * Use `displaySymbol()` from `@/lib/chain/displaySymbol` rather than reading
   * this directly, so the direction of the mapping is enforced in one place.
   */
  nativeSymbol: "AKSUM",

  /**
   * Native token id AS SENT TO THE CHAIN AND THE ENGINE.
   *
   * Changing this is a protocol change, not a copy change. It must not move
   * until the runtime and the engine have renamed the asset, and when they do,
   * market names like `PDEXUSDT` move with it.
   *
   * If these two are ever equal again, the mapping has become a no-op and can
   * be deleted - see displaySymbol.ts.
   */
  nativeAssetId: "PDEX",
} as const;

export type Brand = typeof BRAND;
export type Chain = typeof CHAIN;
