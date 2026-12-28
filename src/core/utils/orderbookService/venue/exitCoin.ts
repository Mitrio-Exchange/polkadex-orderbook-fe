import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { unitsText } from "./units";

export type ExitCoin = { symbol: string; decimals: number };
export const EXIT_COIN_TIMEOUT_MS = 3_000;

const coinOf = (symbol: string, places: string): ExitCoin | null => {
  const decimals = Number(places);
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,15}$/.test(symbol) && /^\d{1,2}$/.test(places) && decimals <= 38 ? { symbol, decimals } : null;
};
type Listed = { isSome: boolean; unwrap(): Iterable<{ toString(): string }> };
type State = { query: { assets?: { metadata?: (id: string) => Promise<{ symbol: { toUtf8(): string }; decimals: Codec }> } } };

/**
 * A coin's name and places for the exit page, from the same node that pays it: this page must work
 * when the exchange is out of reach. null when the network does not name the coin plainly. The page
 * then shows the number and the smallest units. It never rejects, and nothing that is signed uses it.
 */
export const exitCoin = async (api: ApiPromise, at: unknown, asset: string): Promise<ExitCoin | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async (): Promise<ExitCoin | null> => {
    if (asset === "native") {
      // Not registry.chainTokens or chainDecimals: they invent a value when none is published.
      const { tokenSymbol, tokenDecimals } = await api.rpc.system.properties() as unknown as { tokenSymbol: Listed; tokenDecimals: Listed };
      if (!tokenSymbol.isSome || !tokenDecimals.isSome) return null;
      const names = Array.from(tokenSymbol.unwrap(), String); const places = Array.from(tokenDecimals.unwrap(), String);
      return names.length === 1 && places.length === 1 ? coinOf(names[0], places[0]) : null;
    }
    const id = /^local:(\d+)$/.exec(asset)?.[1];
    const metadata = (at as State).query.assets?.metadata;
    if (!id || !metadata) return null;
    const found = await metadata(id);
    return coinOf(found.symbol.toUtf8(), found.decimals.toString());
  };
  try {
    return await Promise.race([read(), new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), EXIT_COIN_TIMEOUT_MS); })]);
  } catch {
    return null;
  } finally { clearTimeout(timer); }
};

/** A coin on the list may carry any name. One that reads as the network's own coin is not shown by name. */
export const plainCoin = (asset: string, coin: ExitCoin | null, native: ExitCoin | null): ExitCoin | null => {
  if (asset === "native" || !coin) return coin;
  const name = coin.symbol.toLowerCase();
  return name === "native" || name === native?.symbol.toLowerCase() ? null : coin;
};

/** The exact amount in whole coins, or null for a coin without a name. */
export const exitCoinText = (units: string, coin: ExitCoin | null | undefined): string | null =>
  coin ? `${unitsText(units, coin.decimals)} ${coin.symbol}` : null;
