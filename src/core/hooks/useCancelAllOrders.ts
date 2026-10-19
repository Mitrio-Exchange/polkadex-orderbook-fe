import { useMutation } from "@tanstack/react-query";

import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";

import { useTrader } from "./venueQueries";

// venue api.md §5.2a: every resting order of one market, signed by the trading key in this browser.
// A bulk cancel sends the orders, balances and book messages its single cancels would (pallet spec
// §18.14 ruling 67), so the account streams carry the result.
export const useCancelAllOrders = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();

  return useMutation({
    mutationFn: async ({ market }: { market: string }) => {
      onHandleInfo?.("Cancelling orders...");
      await venueService().account(trader).cancelAll(market);
    },
    onError: (error: Error) => onHandleError?.(error.message),
    onSuccess: () => onHandleAlert(`Orders cancelled`),
  });
};
