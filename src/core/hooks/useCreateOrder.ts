import { useMutation } from "@tanstack/react-query";

import { OrderSide, OrderType, Market } from "../utils/orderbookService";
import { venueService, type OrderArgs } from "../utils/orderbookService/venue/service";
import type { FillSummary } from "../utils/orderbookService/venue/mapping";
import { orderResult, orderResultText } from "@/lib/trade/orderOptions";
import { useSettingsProvider } from "../providers/public/settings";
import { NOTIFICATIONS } from "../constants";

import { useTrader } from "./venueQueries";
import { orderFailureText } from "@/lib/trade/orderFailure";

type CreateOrderArgs = {
  symbol: string[];
  side: OrderSide;
  price: string;
  orderType: OrderType;
  amount: number | string;
  market: Market;
} & Partial<Pick<OrderArgs, "tif" | "postOnly" | "expiresAtMs" | "approvalValid">>;

// venue api.md §5.1: signed by the trading key in this browser; a logged rejection is an error. The
// account streams carry what it changes (api.md §12), so nothing is read again after it.
export const useCreateOrder = () => {
  const trader = useTrader();
  const { onHandleError, onHandleAlert, onHandleInfo, onPushNotification } =
    useSettingsProvider();

  return useMutation({
    mutationFn: async (args: CreateOrderArgs) => {
      const { side, price, orderType, amount, market, tif, postOnly, expiresAtMs, approvalValid } = args;
      const summary = await venueService()
        .account(trader)
        .trade({ market, side, type: orderType, price, amount, tif, postOnly, expiresAtMs, approvalValid });
      return { ...args, summary };
    },
    onError: (error: Error) => onHandleError?.(orderFailureText(error)),
    onSuccess: (order: CreateOrderArgs & { summary: FillSummary }) => {
      const { side, orderType, amount, market } = order;
      // What the order did, from the write's own reply: an immediate-or-cancel order that traded
      // nothing was not "placed" anywhere, and the notice says what the toast says (review of #44).
      const result = orderResult(order.summary);
      const showToast = result === "none" || result === "unknown" ? onHandleInfo : onHandleAlert;
      showToast?.(orderResultText(result));
      onPushNotification(
        NOTIFICATIONS.placeOrder(
          side,
          orderType,
          amount,
          market.baseAsset.ticker,
          market.quoteAsset.ticker,
          result
        )
      );
    },
  });
};
