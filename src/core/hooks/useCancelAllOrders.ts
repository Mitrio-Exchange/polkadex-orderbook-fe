import { useMutation, useQueryClient } from "@tanstack/react-query";

import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";

import { refreshAfterWrite, useTrader } from "./venueQueries";

// venue api.md §5.2a: every resting order of one market, signed by the trading key in this browser.
export const useCancelAllOrders = () => {
  const queryClient = useQueryClient();
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();

  return useMutation({
    mutationFn: async ({ market }: { market: string }) => {
      onHandleInfo?.("Cancelling orders...");
      await venueService().account(trader).cancelAll(market);
    },
    onSettled: () => refreshAfterWrite(queryClient),
    onError: (error: Error) => onHandleError?.(error.message),
    onSuccess: () => onHandleAlert(`Orders cancelled`),
  });
};
