export type TradeView = "simple" | "pro";
export const TRADE_VIEW_KEY = "orderbook.trade-view.v1";

// Only the view is durable. Amounts, prices, wallet identity and in-flight
// actions must never be stored with this preference or restored from it.
export const loadTradeView = (storage: () => Pick<Storage, "getItem"> = () => window.localStorage): { view: TradeView; failed: boolean } => {
  try { return { view: storage().getItem(TRADE_VIEW_KEY) === "pro" ? "pro" : "simple", failed: false }; }
  catch { return { view: "simple", failed: true }; }
};
export const saveTradeView = (view: TradeView, storage: () => Pick<Storage, "setItem"> = () => window.localStorage): boolean => {
  try { storage().setItem(TRADE_VIEW_KEY, view); return true; }
  catch { return false; }
};
