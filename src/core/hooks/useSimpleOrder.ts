import { useMutation } from "@tanstack/react-query";

import { venueService, type OrderArgs } from "../utils/orderbookService/venue/service";

import { useTrader } from "./venueQueries";
import type { FillSummary } from "../utils/orderbookService/venue/mapping";
import type { ResultBalanceTarget } from "@/lib/trade/resultBalances";

export type SimpleOrderResult = FillSummary & { balanceTarget?: ResultBalanceTarget };

/**
 * The Simple view's order (docs/UX.md 2.2): placed by this browser's trading key,
 * and answered with what it did, read from the write's own reply (FillSummary).
 * Capture the submitting context for a separate, optional result balance read.
 * That read never changes what this write's reply says the trade did.
 */
export const useSimpleOrder = () => {
  const trader = useTrader();
  return useMutation({
    mutationFn: async (args: OrderArgs): Promise<SimpleOrderResult> => {
      const { mainAddress, tradeAddress } = trader;
      const marketId = args.market.id;
      const result = await venueService().account(trader).trade(args);
      if (!mainAddress || !tradeAddress || !Number.isSafeInteger(result.orderId) || !result.orderId ||
        result.orderId < 0 || !["all", "part", "none", "resting"].includes(result.outcome)) return result;
      return { ...result, balanceTarget: { mainAddress, tradeAddress, marketId, orderId: result.orderId } };
    },
  });
};
