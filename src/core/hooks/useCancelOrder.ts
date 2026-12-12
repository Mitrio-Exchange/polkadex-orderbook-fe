import { useMutation } from "@tanstack/react-query";

import { TERMINAL } from "@/copy/terminal";
import { describeCancelError } from "@/lib/orders/cancellable";
import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";

import { useTrader } from "./venueQueries";

// base and quote stay for the callers (lib/orders/cancellable); the venue names an order by id.
export type CancelOrderArgs = {
  orderId: string;
  base: string;
  quote: string;
};

// venue api.md §5.2: signed by the trading key in this browser; the account streams carry the result.
export const useCancelOrder = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();

  return useMutation({
    mutationFn: async ({ orderId }: CancelOrderArgs) => {
      onHandleInfo?.(TERMINAL.cancellingOne);
      await venueService().account(trader).cancel(orderId);
      return orderId;
    },
    onError: (error: Error) => onHandleError?.(describeCancelError(error)),
    onSuccess: id => onHandleAlert(TERMINAL.cancelledOne(id)),
  });
};
