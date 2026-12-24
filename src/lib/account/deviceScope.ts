import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import type { ScopeInput } from "@/venue/codec";
import { MARKET } from "@/venue/codec";
import { parseDecimal, pow10, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

// Product defaults (decision D7). Duration is 90 runtime rolling windows, not a fixed number of days.
// A beta release presets a lower total (decision K1, #99). Both are presets: setup lets a person change them.
export const deviceLimits = (stage: string | undefined) =>
  ({ perOrder: "1000", rolling: stage === "beta" ? "1000" : "5000", windows: 90 }) as const;
export const DEVICE_LIMITS = deviceLimits(import.meta.env.VITE_RELEASE_STAGE);

// Permission amounts must show every approved unit, even for assets with more than 18 decimals.
export const deviceAmountText = (raw: bigint | string, decimals: number): string => {
  const [whole, fraction] = unitsText(raw, decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
};

/*
  The longest market list one scope may carry. The venue has not said how long a
  list ProxyScope.markets accepts (question Q7), and src/venue/codec.ts encodes it
  as an unbounded Vec. 32 is our cap until the venue answers: a longer list is
  refused, never cut short, so a key never gets fewer markets than it showed.
*/
export const MAX_SCOPE_MARKETS = 32;

// Every market priced in one coin (decision D7: a device trades that coin's markets), once each.
export const quoteMarkets = (markets: { id: string; quoteAsset: { id: string } }[], quote: string): string[] =>
  [...new Set(markets.filter((m) => m.quoteAsset?.id === quote).map((m) => m.id))];

/**
 * The markets the one review screen proposes (story A3), or why it cannot
 * propose any. Each refusal is a state the screen names, with its button off.
 */
export type ScopePlan =
  | { state: "ready"; markets: string[] }
  | { state: "no_markets" }
  | { state: "unknown_quote" }
  | { state: "too_many"; count: number };

export const scopePlan = (markets: { id: string; quoteAsset: { id: string } }[], quote: string | null): ScopePlan => {
  if (markets.length === 0) return { state: "no_markets" };
  const ids = quote ? quoteMarkets(markets, quote) : [];
  if (ids.length === 0) return { state: "unknown_quote" };
  if (ids.length > MAX_SCOPE_MARKETS) return { state: "too_many", count: ids.length };
  return { state: "ready", markets: ids };
};

export class DeviceScopeError extends Error {}

function limitUnits(text: string, decimals: number): bigint {
  const amount = parseDecimal(text);
  if (!amount || !amount.digits) throw new DeviceScopeError(T.invalid);
  if (amount.scale > decimals) throw new DeviceScopeError(T.limitSize);
  const units = amount.digits * pow10(decimals - amount.scale);
  if (units >= 2n ** 128n) throw new DeviceScopeError(T.limitSize);
  return units;
}

export const buildDeviceScope = (input: {
  markets: string[]; quoteDecimals: number; perOrder: string; rolling: string; block: number; dailyWindow: number;
}): ScopeInput => {
  const markets = input.markets.map((m) => m.replace("-", "_"));
  // Empty means EVERY market to the pallet, with no quote restriction: never send it by mistake.
  if (markets.length === 0) throw new DeviceScopeError(S.noMarkets);
  if (markets.length > MAX_SCOPE_MARKETS) throw new DeviceScopeError(S.tooMany);
  // One quote coin per scope, because both limits are counted in it; each market once.
  if (new Set(markets).size !== markets.length || new Set(markets.map((m) => m.split("_")[1])).size > 1) {
    throw new DeviceScopeError(T.marketDetails);
  }
  if (markets.some((m) => !MARKET.test(m)) || !Number.isInteger(input.quoteDecimals) || input.quoteDecimals < 0 || input.quoteDecimals > 38) {
    throw new DeviceScopeError(T.marketDetails);
  }
  const perOrder = limitUnits(input.perOrder, input.quoteDecimals);
  const rolling = limitUnits(input.rolling, input.quoteDecimals);
  if (rolling < perOrder) throw new DeviceScopeError(T.invalid);
  const expiry = input.block + input.dailyWindow * DEVICE_LIMITS.windows;
  if (!Number.isSafeInteger(input.block) || input.block < 0 || !Number.isSafeInteger(input.dailyWindow) ||
      input.dailyWindow <= 0 || !Number.isSafeInteger(expiry)) {
    throw new DeviceScopeError(T.networkTiming);
  }
  return { markets, max_order_notional: perOrder.toString(), daily_notional: rolling.toString(), expires_at: expiry };
};
