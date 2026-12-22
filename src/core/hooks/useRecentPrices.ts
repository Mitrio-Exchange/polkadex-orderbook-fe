import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { venueService } from "../utils/orderbookService/venue/service";
import { venueConfig } from "@/config/venue";
import { VenueError } from "@/venue/errors";
import { RECENT_PRICES_MAX_AGE_MS, RECENT_PRICES_REFRESH_MS } from "@/lib/chart/recentPrices";

const busyFeed = (error: unknown) => error instanceof VenueError && error.status === 429;
const retryDelay = 2 * RECENT_PRICES_REFRESH_MS;
const canResume = ({ state }: { state: { error: unknown; errorUpdatedAt: number } }) =>
  !busyFeed(state.error) || Date.now() - state.errorUpdatedAt >= retryDelay;

export function useRecentPrices(marketId: string) {
  const config = venueConfig.ok ? venueConfig.config : null;
  const query = useQuery({
    queryKey: ["venue", "recentPrices", config?.gatewayUrl, config?.genesisHash, config?.venueId, marketId],
    queryFn: ({ signal }) => venueService().recentPrices(marketId, signal),
    enabled: !!marketId, retry: false, gcTime: 0, staleTime: 0, networkMode: "always",
    refetchInterval: (query) => busyFeed(query.state.error)
      ? retryDelay : RECENT_PRICES_REFRESH_MS,
    refetchIntervalInBackground: false, refetchOnWindowFocus: canResume, refetchOnReconnect: canResume,
  });
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = query.data && setTimeout(update, Math.max(0, query.data.checkedAt + RECENT_PRICES_MAX_AGE_MS - Date.now()));
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => { clearTimeout(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, [query.data]);
  const stale = query.isError || !!query.data && Date.now() - query.data.checkedAt >= RECENT_PRICES_MAX_AGE_MS;
  const state = query.isPending ? "loading" : query.data?.points.length ? "ready"
    : stale ? "failed" : "empty";
  const busy = busyFeed(query.error);
  return { state, busy, data: query.data, stale, checking: query.isFetching,
    refresh: () => { if (marketId && !busy && !query.isFetching) void query.refetch({ cancelRefetch: false }); } } as const;
}
