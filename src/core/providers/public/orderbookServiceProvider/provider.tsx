import { FC, PropsWithChildren, useEffect, useState } from "react";
import { engineOrderbookService } from "@orderbook/core/utils/orderbookService";

import * as T from "./types";
import { initialState, Provider } from "./context";
export const OrderbookServiceProvider: FC<
  PropsWithChildren<{
    onError?: (value: string) => void;
    onNotification?: (value: string) => void;
  }>
> = ({ children }) => {
  const [state, setState] = useState<T.OrderbookServiceState>(initialState);

  const enable = async () => {
    // Clear a previous failure before retrying, or a successful retry would
    // still render as broken.
    setState((prev) => ({ ...prev, isError: false, errorMessage: undefined }));

    if (!engineOrderbookService.isReady()) {
      await engineOrderbookService.init();
    }
    // Markets and Assets are cached, so promise will not take much time
    const [markets, assets] = await Promise.all([
      engineOrderbookService.query.getMarkets(),
      engineOrderbookService.query.getAssets(),
    ]);

    setState({
      service: engineOrderbookService,
      markets,
      assets,
      isError: false,
    });
  };

  useEffect(() => {
    /*
      THE CATCH IS THE FIX. This was `enable().then(...)` with no rejection
      handler: a dead GRAPHQL_URL threw inside `init()` or `getMarkets()`, the
      rejection went unhandled, `setState` never ran, and `isReady()` stayed
      false forever. Every consumer derives `loading: !isReady`, so the whole
      app spun indefinitely and told nobody why.

      Recording the failure is what lets Markets say "Could not load" instead of
      "No markets found." - the difference between admitting uncertainty and
      asserting something false about the exchange.
    */
    enable().catch((e: unknown) => {
      const message = e instanceof Error ? e.message : String(e);
      // Loud on the console as well as in state: this is the single point every
      // market list in the app depends on, and a silent failure here looks like
      // an empty exchange.
      console.error("Orderbook service failed to initialise:", e);
      setState((prev) => ({ ...prev, isError: true, errorMessage: message }));
    });
  }, []);
  return (
    <Provider
      value={{ ...state, enable, isReady: engineOrderbookService?.isReady() }}
    >
      {children}
    </Provider>
  );
};
