import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTrader } from "./venueQueries";
import { venueService } from "../utils/orderbookService/venue/service";
import { venueConfig } from "@/config/venue";
import { WAITING_TRADES_MAX_AGE_MS, WAITING_TRADES_REFRESH_MS, WaitingTradesError } from "@/lib/trade/waitingTrades";

const waitForUser = (error: unknown) => error instanceof WaitingTradesError && ["locked", "access"].includes(error.reason);

export function useWaitingTrades(marketId: string) {
  const trader = useTrader();
  const config = venueConfig.ok ? venueConfig.config : null;
  const key = ["venue", "waitingTrades", config?.gatewayUrl, config?.genesisHash, config?.venueId,
    trader.mainAddress, trader.tradeAddress, marketId];
  const enabled = !!(marketId && trader.mainAddress && trader.tradeAddress);
  const query = useQuery({
    queryKey: key, enabled, queryFn: ({ signal }) => venueService().account(trader).waitingTrades(marketId, signal),
    retry: false, gcTime: 0, staleTime: 0, networkMode: "always",
    refetchInterval: q => waitForUser(q.state.error) ? false
      : q.state.error instanceof WaitingTradesError && q.state.error.reason === "busy" ? 60_000 : WAITING_TRADES_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: q => waitForUser(q.state.error) ? false : "always",
    refetchOnReconnect: q => waitForUser(q.state.error) ? false : "always",
  });
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = query.data && setTimeout(update, Math.max(0, query.data.checkedAt + WAITING_TRADES_MAX_AGE_MS - Date.now()));
    window.addEventListener("focus", update); document.addEventListener("visibilitychange", update);
    return () => { clearTimeout(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, [query.data]);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const identity = JSON.stringify(key);
  const live = useRef({ identity, enabled, fetching: query.isFetching });
  live.current = { identity, enabled, fetching: query.isFetching };
  const refresh = async () => {
    if (!mounted.current || !live.current.enabled || live.current.identity !== identity || live.current.fetching) return;
    live.current.fetching = true;
    try { await query.refetch({ cancelRefetch: false }); }
    finally { if (live.current.identity === identity) live.current.fetching = false; }
  };
  const state = query.isPending ? "loading" : query.isError
    ? query.error instanceof WaitingTradesError ? query.error.reason : "failed"
    : !query.data || Date.now() - query.data.checkedAt >= WAITING_TRADES_MAX_AGE_MS ? "stale"
    : query.data.rows.length ? "ready" : query.data.complete ? "empty" : "partialEmpty";
  return { query, state, refresh, identity } as const;
}
