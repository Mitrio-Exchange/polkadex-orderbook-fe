import { CHAIN } from "@/config/brand";

/**
 * The one place a token's displayed symbol meets the id we transmit.
 *
 * WHY THIS EXISTS
 * The native token's display name and its protocol id are different things. For
 * a while they differed (PDEX was shown as AKSUM while the chain still said
 * PDEX); on 2026-10-29 the chain went back to Polkadex and PDEX, so today they
 * are equal and every function here is an identity. It stays because it is the
 * rebrand seam: if the token is ever shown under another name again, that is a
 * one-line change in `CHAIN.nativeSymbol`, and nothing that talks to the chain
 * is touched. docs/REBRANDING.md.
 *
 * THE DIRECTION IS THE WHOLE POINT, AND IT IS ONE-WAY
 *
 *   engine -> user     map the id to the shown symbol   <- this module
 *   user   -> engine   never mapped, ever
 *
 * There is deliberately no inverse function here. If a value is on its way to
 * an order, an extrinsic, a subscription or a query key, it must be the raw id
 * and must not have been through this. The absence of an inverse is what makes
 * that hard to get wrong: there is nothing to call.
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
