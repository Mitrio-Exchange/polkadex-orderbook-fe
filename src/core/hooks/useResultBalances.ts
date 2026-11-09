import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import type { ResultBalanceTarget } from "@/lib/trade/resultBalances";
import { venueService } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

export function useResultBalances(target: ResultBalanceTarget) {
  const trader = useTrader();
  const sameOwner = trader.mainAddress === target.mainAddress && trader.tradeAddress === target.tradeAddress;
  const config = venueConfig.ok ? venueConfig.config : null;
  const key = ["venue", "resultBalances", config?.gatewayUrl, config?.genesisHash, config?.venueId,
    target.mainAddress, target.tradeAddress, target.marketId, target.orderId, sameOwner];
  const query = useQuery({
    queryKey: key, enabled: sameOwner,
    queryFn: ({ signal }) => venueService().account(trader).resultBalances(target.marketId, target.orderId, signal),
    retry: false, gcTime: 0, staleTime: 0, networkMode: "always",
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const identity = JSON.stringify(key);
  const live = useRef({ identity, sameOwner, fetching: query.isFetching });
  live.current = { identity, sameOwner, fetching: query.isFetching };
  const refresh = async () => {
    if (!mounted.current || !live.current.sameOwner || live.current.identity !== identity || live.current.fetching) return;
    // Also guards two clicks before React renders the fetching state.
    live.current.fetching = true;
    try { await query.refetch(); } finally { live.current.fetching = false; }
  };
  return { query, sameOwner, refresh };
}
