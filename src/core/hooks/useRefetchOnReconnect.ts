import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";

import { onStreamReconnected } from "../helpers/streamHealth";

/**
 * Refetch every snapshot on screen when the websocket comes back after a drop.
 *
 * Live streams resume by themselves; the events sent while the socket was down
 * do not. Book diffs carry absolute levels, so a missed one leaves the book
 * wrong (even crossed) until that exact price changes again; balances and open
 * orders are the same story. All ACTIVE queries rather than a hand-kept list of
 * keys, which would drift as queries are added. It happens once per reconnect,
 * so the cost is one round of refetches. See helpers/streamHealth.ts.
 */
export const useRefetchOnReconnect = (queryClient: QueryClient): void => {
  useEffect(
    () =>
      onStreamReconnected(() => {
        void queryClient.invalidateQueries({ refetchType: "active" });
      }),
    [queryClient]
  );
};
