const list = [{
  id: "native-local:7", name: "Unit/VQ", last: null, volume: null, price_change_percent_num: null,
  baseAsset: { id: "native", ticker: "Unit", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "VQ", decimal: 6 },
  price_tick_size: 0.001, qty_step_size: 0.001, minNotionalText: "1",
  orderTerms: { lot: "1000000000", tick: "1", minNotional: "1000000" },
}];
export const useMarkets = () => ({ list, loading: false, tickersRead: 0 });
