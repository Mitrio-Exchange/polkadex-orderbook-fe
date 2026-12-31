import { useEffect } from "react";
import { toast } from "sonner";
import { CHART_COPY } from "../../src/copy/chart";

const list = [{
  id: "native-local:7", name: "Unit/VQ", last: null, volume: null, price_change_percent_num: null,
  baseAsset: { id: "native", ticker: "Unit", decimal: 12 },
  quoteAsset: { id: "local:7", ticker: "VQ", decimal: 6 },
  price_tick_size: 0.001, qty_step_size: 0.001, minNotionalText: "1",
  orderTerms: { lot: "1000000000", tick: "1", minNotional: "1000000" },
}];
const params = new URLSearchParams(location.search);
if (params.get("pairs") === "hyphenated") {
  // A valid market whose ticker cannot be split into a feed symbol and quote.
  list.push({ ...list[0], id: "local:8-local:7", name: "Unit-A/VQ",
    baseAsset: { ...list[0].baseAsset, id: "local:8", ticker: "Unit-A" } });
}
if (params.get("pairs") === "2") {
  list.push({ ...list[0], id: "local:8-local:7", name: "Other/VQ",
    baseAsset: { ...list[0].baseAsset, id: "local:8", ticker: "Other" } });
}

export function useMarkets() {
  // Exercise real notice placement and dismissal independently of the
  // Simple chart's inline-only error. Never seed notices by default.
  useEffect(() => {
    if (params.get("marketNotice") === "1") toast.error(CHART_COPY.unsupported, { id: "fixture-chart" });
  }, []);
  return { list, loading: false, tickersRead: 0 };
}
