import { CHAIN } from "@/config/brand";

/**
 * Show the user the new token symbol while continuing to send the old id.
 *
 * WHY THIS EXISTS
 * Polkadex is being renamed to Aksum Network, and the native token with it. The
 * front end is going first: the runtime and the off-chain engine still identify
 * that token as `PDEX`, and market names are still `PDEXUSDT`.
 *
 * So this is NOT a rename. A rename would mean editing the identifiers, and
 * every asset lookup, fee check and market subscription would stop matching on
 * the first deploy.
 *
 * THE DIRECTION IS THE WHOLE POINT, AND IT IS ONE-WAY
 *
 *   engine -> user     map PDEX to AKSUM        <- this module
 *   user   -> engine   never mapped, ever
 *
 * There is deliberately no inverse function here. If a value is on its way to
 * `mutateAsync`, an extrinsic, a subscription or a query key, it must be the
 * raw id and must not have been through this. The absence of an inverse is what
 * makes that hard to get wrong: there is nothing to call.
 *
 * WHEN THE CHAIN CATCHES UP
 * Set `CHAIN.nativeAssetId` equal to `CHAIN.nativeSymbol`. Every function here
 * becomes an identity and can be deleted. `isMappingActive()` exists so a test
 * can assert that day has not silently arrived.
 *
 * Import-free apart from the config it reads.
 */

/**
 * True while the displayed symbol differs from the id we transmit.
 *
 * The `as string` widening is deliberate. `CHAIN` is `as const`, so the compiler
 * knows both literals and correctly points out that today this comparison can
 * only be true. That is the state of the world right now, not an error - and the
 * function exists precisely so a test fails on the day it stops being true, when
 * the chain catches up and this whole module becomes dead code.
 */
export const isMappingActive = (): boolean =>
  (CHAIN.nativeSymbol as string) !== (CHAIN.nativeAssetId as string);

/**
 * A ticker as the user should read it.
 *
 * Case-insensitive on the way in because the engine is not consistent - assets
 * arrive as `PDEX` from some queries and `pdex` from others - but always returns
 * the configured casing, so the UI cannot end up showing two spellings of the
 * same token.
 *
 * Anything that is not the native token passes through untouched. USDT is USDT
 * on both sides of this rename.
 */
export const displaySymbol = (ticker: string | null | undefined): string => {
  if (!ticker) return "";
  return ticker.trim().toUpperCase() === CHAIN.nativeAssetId.toUpperCase()
    ? CHAIN.nativeSymbol
    : ticker;
};

/**
 * A market label, e.g. `PDEX-2` or a base/quote pair, as the user should read it.
 *
 * Takes the two sides separately rather than parsing a market string, because
 * market id formats differ across the engine (`PDEX-2`, `PDEXUSDT`) and a parser
 * would be one more thing to get wrong for a purely cosmetic gain.
 */
export const displayPair = (
  base: string | null | undefined,
  quote: string | null | undefined,
  separator = "/"
): string => {
  const b = displaySymbol(base);
  const q = displaySymbol(quote);
  if (!b && !q) return "";
  if (!q) return b;
  if (!b) return q;
  return `${b}${separator}${q}`;
};

/**
 * The native token, as shown. Shorthand for the commonest case, which is copy
 * about network fees.
 */
export const nativeSymbol = (): string => CHAIN.nativeSymbol;
