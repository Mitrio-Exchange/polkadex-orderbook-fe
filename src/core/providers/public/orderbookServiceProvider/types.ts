import { PropsWithChildren } from "react";
import { Market, Asset } from "@orderbook/core/utils/orderbookService";

export type OrderbookServiceState = {
  markets: Market[];
  assets: Asset[];
  /**
   * The init or the first markets/assets read threw.
   *
   * WHY THIS FIELD EXISTS
   * Before it, this provider had no failure channel whatsoever. `enable()` was
   * called as `enable().then(...)` with no `.catch`, so a rejected
   * `getMarkets()` produced an unhandled rejection, `setState` never ran, and
   * `isReady()` stayed false. Every consumer computes `loading: !isReady`, so a
   * dead backend rendered as a spinner that ran until the tab was closed - on
   * Markets, which is the front door.
   *
   * A spinner is a promise that something is on its way. Nothing was.
   */
  isError: boolean;
  /** A retry can still be reading while isReady describes the last successful snapshot. */
  isReading: boolean;
  /**
   * Kept verbatim from the thrown error, never replaced with friendly text.
   * The UI decides what a user sees; this is what a developer needs, and the
   * one thing a "something went wrong" screen destroys.
   */
  errorMessage?: string;
};

export type OrderbookServiceContextProps = OrderbookServiceState & {
  isReady: boolean;
  enable: () => Promise<void>;
};
export type OrderbookServiceProviderProps = PropsWithChildren<{
  value: OrderbookServiceContextProps;
}>;
