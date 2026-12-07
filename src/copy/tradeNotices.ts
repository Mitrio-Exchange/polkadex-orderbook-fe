import { TERMS } from "./terms";

export const TRADE_NOTICES = {
  buyNow: "Buy now",
  sellNow: "Sell now",
  buyAtPrice: "Buy at your price",
  sellAtPrice: "Sell at your price",
  title: (label: string, result: string) => `${label}: ${result}`,
  buyRequest: (size: string, quote: string) => `You asked to buy ${size} for ${quote}.`,
  sellRequest: (size: string, quote: string) => `You asked to sell ${size} for ${quote}.`,
  cancelled: "Cancelled",
  nextFunds: `If you need coins to trade, choose ${TERMS.addFunds}.`,
} as const;
