import { FC, PropsWithChildren, useCallback, useEffect, useRef, useState } from "react";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";

import * as T from "./types";
import { initialState, Provider } from "./context";
export const OrderbookServiceProvider: FC<
  PropsWithChildren<{
    onError?: (value: string) => void;
    onNotification?: (value: string) => void;
  }>
> = ({ children }) => {
  const [state, setState] = useState<T.OrderbookServiceState>(initialState);
  const [isReady, setIsReady] = useState(false);

  const pending = useRef<Promise<void> | null>(null);

  // Mount and manual recovery share one read and one failure path. A failed
  // read must leave loading and offer another attempt, never an empty list.
  const enable = useCallback(() => {
    if (pending.current) return pending.current;
    const read = async () => {
      setState(prev => ({ ...prev, isReading: true, isError: false, errorMessage: undefined }));
      try {
        const { markets, assets } = await venueService().markets();
        setState({ markets, assets, isReading: false, isError: false });
        setIsReady(true);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.error("Orderbook service failed to initialise:", e);
        setState(prev => ({ ...prev, isReading: false, isError: true, errorMessage: message }));
      }
    };
    pending.current = read().finally(() => { pending.current = null; });
    return pending.current;
  }, []);

  useEffect(() => { void enable(); }, [enable]);

  return (
    <Provider value={{ ...state, enable, isReady }}>
      {children}
    </Provider>
  );
};
