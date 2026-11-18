import { useMutation } from "@tanstack/react-query";

import { OrderSide, OrderType, Market } from "../utils/orderbookService";
import { venueService } from "../utils/orderbookService/venue/service";
import { useSettingsProvider } from "../providers/public/settings";
import { NOTIFICATIONS } from "../constants";

import { useTrader } from "./venueQueries";
import { orderFailureText } from "@/features/simpleTrade/messages";

type CreateOrderArgs = {
  symbol: string[];
  side: OrderSide;
  price: string;
  orderType: OrderType;
  amount: number | string;
  market: Market;
};

// venue api.md §5.1: signed by the trading key in this browser; a logged rejection is an error. The
// account streams carry what it changes (api.md §12), so nothing is read again after it.
export const useCreateOrder = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onPushNotification } =
    useSettingsProvider();

  return useMutation({
    mutationFn: async (args: CreateOrderArgs) => {
      const { side, price, orderType, amount, market } = args;
      await venueService()
        .account(trader)
        .place({ market, side, type: orderType, price, amount });
      return args;
    },
    onError: (error: Error) => onHandleError?.(orderFailureText(error)),
    onSuccess: (order: CreateOrderArgs) => {
      const { side, orderType, amount, market } = order;
      onHandleAlert("Order placed");
      onPushNotification(
        NOTIFICATIONS.placeOrder(
          side,
          orderType,
          amount,
          market.baseAsset.ticker,
          market.quoteAsset.ticker
        )
      );
    },
  });
};
