import { useMutation, useQueryClient } from "@tanstack/react-query";

import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";

import { refreshAfterWrite, useTrader } from "./venueQueries";

// base and quote stay for the callers (lib/orders/cancellable); the venue names an order by id.
export type CancelOrderArgs = {
  orderId: string;
  base: string;
  quote: string;
};

// venue api.md §5.2: signed by the trading key in this browser.
export const useCancelOrder = () => {
  const queryClient = useQueryClient();
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();

  return useMutation({
    mutationFn: async ({ orderId }: CancelOrderArgs) => {
      onHandleInfo?.("Cancelling order...");
      await venueService().account(trader).cancel(orderId);
      return orderId;
    },
    onSettled: () => refreshAfterWrite(queryClient),
    onError: (error: Error) => onHandleError?.(error.message),
    onSuccess: (e) => onHandleAlert(`Order cancelled: ${e}`),
  });
};
