import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { BALANCE_MAX_AGE_MS } from "@/lib/wallet/balanceFreshness";
import { onTheWay } from "@/lib/wallet/onTheWay";
import { QUERY_KEYS } from "../constants";
import type { Transaction } from "../utils/orderbookService";
import { depositsQuery, withdrawalsQuery } from "./useTransactions";
import { retryRead, useTrader } from "./venueQueries";

export type OnTheWayScope = "none" | "deposits" | "all";

// A read that failed for good, such as a locked key, waits for the user and not for a timer.
const again = (query: { state: { error: Error | null } }) =>
  !query.state.error || retryRead(0, query.state.error) ? 30_000 : false;

type Read = { data?: { data: Transaction[]; checkedAt: number }; isError: boolean; isStale: boolean };
const rowsOf = ({ data, isError, isStale }: Read) => {
  const age = Date.now() - (data?.checkedAt ?? NaN);
  return data && !isError && !isStale && age >= 0 && age < BALANCE_MAX_AGE_MS ? data.data : null;
};

/** What moves between the wallet and the exchange, per coin. Null: not read, so not known. */
export function useOnTheWay(scope: OnTheWayScope) {
  const client = useQueryClient();
  const trader = useTrader();
  const { mainAddress, tradeAddress } = trader;
  const shared = { staleTime: BALANCE_MAX_AGE_MS, refetchInterval: again } as const;
  const deposits = rowsOf(useQuery({ ...depositsQuery(trader), ...shared, enabled: scope !== "none" && Boolean(mainAddress) }));
  const sends = rowsOf(useQuery({ ...withdrawalsQuery(trader), ...shared, enabled: scope === "all" && Boolean(mainAddress && tradeAddress) }));
  const toExchange = useMemo(() => deposits && scope !== "none" ? onTheWay(deposits, "deposit") : null, [deposits, scope]);
  const toWallet = useMemo(() => sends && scope === "all" ? onTheWay(sends, "withdrawal") : null, [sends, scope]);

  // Coins that arrive, or leave, change both balances. The transfers were read just now.
  const seen = useRef<Record<string, string>>({});
  useEffect(() => {
    let moved = false;
    for (const [side, coins] of Object.entries({ toExchange, toWallet })) {
      if (!coins) continue;
      const key = JSON.stringify([mainAddress, side]), now = JSON.stringify([...coins]);
      moved ||= key in seen.current && seen.current[key] !== now;
      seen.current[key] = now;
    }
    if (!moved) return;
    void client.invalidateQueries({ queryKey: QUERY_KEYS.tradingBalances(mainAddress) });
    void client.invalidateQueries({ queryKey: QUERY_KEYS.onChainBalances(mainAddress) });
  }, [client, mainAddress, toExchange, toWallet]);

  return { toExchange, toWallet };
}
