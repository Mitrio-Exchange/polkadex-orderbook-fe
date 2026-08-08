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
    });
  };
  useEffect(() => {
    enable().then(() => console.log("Initializing orderbook service..."));
  }, []);
  return (
    <Provider
      value={{ ...state, enable, isReady: engineOrderbookService?.isReady() }}
    >
      {children}
    </Provider>
  );
};
