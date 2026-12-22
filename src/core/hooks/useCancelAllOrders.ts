import { useMutation } from "@tanstack/react-query";
import type { WriteReply } from "@/venue/wire";
import { TERMINAL } from "@/copy/terminal";
import { bulkCancelError } from "@/lib/orders/bulkCancelError";
import { venueMarketId } from "../utils/orderbookService/venue/mapping";
import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";
import { useTrader } from "./venueQueries";

class MissingMarket extends Error {}

type Scope = { market: string } | { allMarkets: true };

// Venue API 5.2a emits one close per cancelled order, then a single summary.
function confirmedCount(reply: WriteReply, market: string | null): number | null {
  if (!reply.logged || reply.rejected !== null || !Number.isSafeInteger(reply.seq) || reply.seq <= 0) return null;
  const summary = reply.outcome.at(-1);
  if (!summary || !("bulk_cancelled" in summary) || summary.market !== market ||
      summary.bulk_cancelled !== reply.outcome.length - 1) return null;
  const seen = new Set<number>();
  for (const effect of reply.outcome.slice(0, -1)) {
    if (!("closed" in effect) || effect.reason !== "Cancelled" || !Number.isSafeInteger(effect.closed) ||
        effect.closed <= 0 || effect.closed >= reply.seq || seen.has(effect.closed)) return null;
    seen.add(effect.closed);
  }
  return summary.bulk_cancelled;
}

export const useCancelAllOrders = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();
  return useMutation({
    mutationFn: async (scope: Scope) => {
      const global = "allMarkets" in scope && scope.allMarkets === true;
      const market = "market" in scope ? scope.market : undefined;
      if (global ? "market" in scope : !market?.trim()) throw new MissingMarket(TERMINAL.chooseMarket);
      onHandleInfo?.(TERMINAL.cancelling);
      const reply = await venueService().account(trader).cancelAll(market);
      const expected = market ? venueMarketId(market) : null;
      return confirmedCount(reply, expected);
    },
    onError: (error: Error) => onHandleError?.(error instanceof MissingMarket ? TERMINAL.chooseMarket : bulkCancelError(error)),
    onSuccess: count => count === null ? (onHandleInfo ?? onHandleError)?.(TERMINAL.unchecked) : onHandleAlert(TERMINAL.cancelled(count)),
  });
};
