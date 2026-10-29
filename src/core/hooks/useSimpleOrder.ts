import { useMutation } from "@tanstack/react-query";

import { venueService, type OrderArgs } from "../utils/orderbookService/venue/service";

import { useTrader } from "./venueQueries";

/**
 * The Simple view's order (docs/UX.md 2.2): placed by this browser's trading key,
 * and answered with what it did, read from the write's own reply (FillSummary).
 * The account streams carry the new balances; nothing is read again here.
 */
export const useSimpleOrder = () => {
  const trader = useTrader();
  return useMutation({
    mutationFn: (args: OrderArgs) => venueService().account(trader).trade(args),
  });
};
