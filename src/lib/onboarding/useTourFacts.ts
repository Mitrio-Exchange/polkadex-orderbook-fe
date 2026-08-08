import { useProfile } from "@orderbook/core/providers/user/profile";
import { useFunds } from "@orderbook/core/hooks";
import { useOrderHistory } from "@orderbook/core/hooks";

import type { TourFacts } from "./tour";

/**
 * The four booleans the walk-through reasons about, derived from real state.
 *
 * In ONE place on purpose. Four booleans assembled independently in three
 * screens is four booleans that eventually disagree, and the screen that
 * disagrees is the one showing "connect your wallet" to somebody mid-trade.
 *
 * Every value here answers "what does the world say", never "what did the user
 * click". That is the whole premise of tour.ts.
 */
export const useTourFacts = (): TourFacts => {
  const { selectedAddresses } = useProfile();
  const { balances } = useFunds();
  const { orderHistory } = useOrderHistory(1);

  const mainAddress = selectedAddresses?.mainAddress ?? "";
  const tradeAddress = selectedAddresses?.tradeAddress ?? "";

  return {
    isConnected: Boolean(mainAddress),
    // A wallet without a trading account is a HALF-finished connect: the
    // account-flow design batches proxy registration into the connect
    // signature, so telling this user "now add money" strands them at a step
    // that cannot work.
    hasTradingAccount: Boolean(tradeAddress),
    // Any positive free balance counts. Deliberately not "enough to trade" -
    // that is a per-market question, and answering it here would make the tour
    // disagree with the order form.
    hasBalance: (balances ?? []).some((b) => Number(b?.free ?? 0) > 0),
    // One order is enough. Asking for a FILLED order would leave someone with a
    // resting limit order stuck on step 3 forever, being told to do the thing
    // they have already done.
    hasTraded: (orderHistory ?? []).length > 0,
  };
};
