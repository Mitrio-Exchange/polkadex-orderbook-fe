import { PRICED_ORDER as T } from "@/copy/pricedOrder";
import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { amountText } from "@/lib/trade/display";
import { parseDecimal } from "@orderbook/core/utils/orderbookService/venue/units";
import { resultView, type Coins, type ResultView, type TradeResult } from "./messages";

/** A GTC reply is a snapshot. Never describe its waiting part as stopped. */
export function pricedResult(result: TradeResult, side: "buy" | "sell", coins: Coins): ResultView {
  if ("error" in result || result.outcome !== "resting") return resultView(result, side, coins);
  const waiting = result.restingBase === undefined ? null : parseDecimal(result.restingBase);
  if (!waiting || waiting.digits === 0n) return { tone: "warn", headline: SIMPLE_TRADE.unknownResult, detail: null };
  const filled = parseDecimal(result.base);
  if (!filled) return { tone: "warn", headline: SIMPLE_TRADE.unknownResult, detail: null };
  return { tone: "good", headline: filled.digits === 0n ? T.placed : resultView({ ...result, outcome: "all" }, side, coins).headline,
    detail: (side === "buy" ? T.waitingBuy : T.waitingSell)(amountText(result.restingBase!, 38, "down"), coins.base) };
}
