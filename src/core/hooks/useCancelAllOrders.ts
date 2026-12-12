import { useMutation } from "@tanstack/react-query";
import { TERMINAL } from "@/copy/terminal";
import { bulkCancelError } from "@/lib/orders/bulkCancelError";
import { venueMarketId } from "../utils/orderbookService/venue/mapping";
import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";
import { useTrader } from "./venueQueries";

class MissingMarket extends Error {}

type Scope = { market: string } | { allMarkets: true };

export const useCancelAllOrders = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();
  return useMutation({
    mutationFn: async (scope: Scope) => {
      const global = "allMarkets" in scope && scope.allMarkets === true;
      const market = "market" in scope ? scope.market : undefined;
      if (!global && !market?.trim()) throw new MissingMarket(TERMINAL.chooseMarket);
      onHandleInfo?.(TERMINAL.cancelling);
      const reply = await venueService().account(trader).cancelAll(market);
      const expected = market ? venueMarketId(market) : null;
      for (const effect of reply.outcome) {
        if ("bulk_cancelled" in effect && effect.market === expected) {
          const count = effect.bulk_cancelled;
          return Number.isSafeInteger(count) && count >= 0 ? count : null;
        }
      }
      return null;
    },
    onError: (error: Error) => onHandleError?.(error instanceof MissingMarket ? TERMINAL.chooseMarket : bulkCancelError(error)),
    onSuccess: count => count === null ? (onHandleInfo ?? onHandleError)?.(TERMINAL.unchecked) : onHandleAlert(TERMINAL.cancelled(count)),
  });
};
