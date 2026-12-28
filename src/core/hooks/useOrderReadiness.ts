import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { venueService } from "../utils/orderbookService/venue/service";
import { venueConfig } from "@/config/venue";
import { orderReadinessFresh, ORDER_READINESS_MAX_AGE_MS, ORDER_READINESS_REFRESH_MS, type OrderReadiness } from "@/lib/trade/orderReadiness";

export function useOrderReadiness(enabled: boolean) {
  const config = venueConfig.ok ? venueConfig.config : null;
  const client = useQueryClient();
  const queryKey = ["venue", "orderReadiness", config?.gatewayUrl, config?.genesisHash, config?.venueId];
  const query = useQuery({
    queryKey, queryFn: ({ signal }) => venueService().orderReadiness(signal), enabled,
    // This poll has its own status and retry button. The preflight error
    // mentions an unsent order, even when the user has never submitted one.
    meta: { errorShownInline: true },
    retry: false, gcTime: 0, staleTime: 0,
    // Run the bounded read even when navigator reports offline, so the screen
    // gets a failure instead of an indefinitely queued query.
    networkMode: "always", refetchOnReconnect: "always",
    refetchInterval: ORDER_READINESS_REFRESH_MS, refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
  });
  const [, setNow] = useState(Date.now);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = query.data && setTimeout(update, Math.max(0, query.data.checkedAt + ORDER_READINESS_MAX_AGE_MS - Date.now()));
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [query.data]);
  // Unlock can hold an old callback. Consult the live cache and clock, including
  // a refresh that started before React had time to render its loading state.
  const latest = useRef({ enabled, queryKey });
  latest.current = { enabled, queryKey };
  const canSubmit = useCallback(() => {
    const current = client.getQueryState<OrderReadiness>(latest.current.queryKey);
    return mounted.current && latest.current.enabled && current?.status === "success" &&
      current.fetchStatus === "idle" && current.data?.state === "open" && orderReadinessFresh(current.data);
  }, [client]);
  const state: OrderReadiness["state"] | "loading" | "checking" | "failed" | "stale" = !enabled || query.isPending ? "loading"
    : query.isFetching ? "checking" : query.isError ? "failed"
    : !orderReadinessFresh(query.data) ? "stale" : query.data!.state;
  // The last answer stays the best one while a new check runs, so the way out does not come and go.
  return { state, halted: enabled && query.data?.state === "halted", ready: state === "open", checking: query.isFetching, canSubmit,
    refresh: () => { if (enabled && !query.isFetching) void query.refetch(); } } as const;
}

export type OrderReadinessView = ReturnType<typeof useOrderReadiness>;
