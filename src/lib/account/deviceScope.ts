import type { ScopeInput } from "@/venue/codec";
import { MARKET } from "@/venue/codec";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

// Product defaults. Duration is 90 runtime rolling windows, not a fixed number of days.
export const DEVICE_LIMITS = { perOrder: "1000", rolling: "5000", windows: 90 } as const;

// Permission amounts must show every approved unit, even for assets with more than 18 decimals.
export const deviceAmountText = (raw: bigint | string, decimals: number): string => {
  const [whole, fraction] = unitsText(raw, decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
};

export const buildDeviceScope = (input: {
  market: string; quoteDecimals: number; perOrder: string; rolling: string; block: number; dailyWindow: number;
}): ScopeInput => {
  const market = input.market.replace("-", "_");
  if (!MARKET.test(market) || !Number.isInteger(input.quoteDecimals) || input.quoteDecimals < 0 || input.quoteDecimals > 38) {
    throw new Error("The market's units are not known.");
  }
  const perOrder = textUnits(input.perOrder.trim(), input.quoteDecimals);
  const rolling = textUnits(input.rolling.trim(), input.quoteDecimals);
  const expiry = input.block + input.dailyWindow * DEVICE_LIMITS.windows;
  if (perOrder === null || rolling === null || perOrder <= 0n || rolling < perOrder || rolling >= 2n ** 128n ||
      !Number.isSafeInteger(input.block) || input.block < 0 || !Number.isSafeInteger(input.dailyWindow) ||
      input.dailyWindow <= 0 || !Number.isSafeInteger(expiry)) {
    throw new Error("Use positive limits. The total must cover one trade.");
  }
  return { markets: [market], max_order_notional: perOrder.toString(), daily_notional: rolling.toString(), expires_at: expiry };
};
