import { useQuery, useQueryClient } from "@tanstack/react-query";

import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";

const BOOK_MAX_AGE_MS = 60_000;

/**
 * A market's book as exact [price, size] text levels, from the same cache the
 * order book and its stream keep live (useOrderbook reads this key too). For
 * arithmetic on the book (lib/trade); useOrderbook's levels are grouped for
 * display and must not be used for that.
 */
function useBookQuery(marketId: string | undefined, simple: boolean) {
  const client = useQueryClient();
  const key = QUERY_KEYS.orderBook(marketId ?? "");
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      // [price, size] text in whole tokens, as the subscription provider writes it.
      const { bids, asks } = await venueService().book(marketId as string);
      bids.sort((a, b) => Number(a[0]) - Number(b[0]));
      asks.sort((a, b) => Number(a[0]) - Number(b[0]));
      return { bids, asks };
    },
    enabled: Boolean(marketId),
    // Simple has its own inline failure and retry. Do not queue an offline
    // read indefinitely or show a second error in a toast.
    ...(simple && { networkMode: "always" as const, retry: false, meta: { errorShownInline: true } }),
    refetchOnMount: false,
    refetchOnWindowFocus: "always",
    staleTime: BOOK_MAX_AGE_MS,
    // Subscribers showing an estimate need a render even when cached levels stay identical.
    notifyOnChangeProps: ["data", "dataUpdatedAt", "status", "isStale", "fetchStatus"],
    refetchInterval: 30 * 1000,
  });
  const { data } = query;
  // A delayed unlock can resume before React renders a stream update or read failure.
  const readCurrent = () => {
    const state = client.getQueryState<typeof data>(key);
    const age = Date.now() - (state?.dataUpdatedAt ?? 0);
    return state?.status === "success" && !state.isInvalidated && age >= 0 && age < BOOK_MAX_AGE_MS ? state.data ?? null : null;
  };
  return { query, readCurrent };
}

export function useBookLevels(marketId: string | undefined) {
  const { query, readCurrent } = useBookQuery(marketId, false);
  return query.data ? { ...query.data, readCurrent } : null;
}

export function useSimpleBook(marketId: string | undefined) {
  const { query, readCurrent } = useBookQuery(marketId, true);
  const levels = readCurrent();
  return {
    levels,
    readCurrent,
    failed: !!marketId && !levels && !query.isFetching && !query.isPending,
    retry: () => { if (marketId && !query.isFetching) void query.refetch(); },
  };
}

/** The 20-level stream must never overwrite the 200-level display snapshot. */
export function useDepthBook(marketId: string, multiple: 10 | 100 = 10) {
  return useQuery({
    queryKey: [...QUERY_KEYS.orderBook(marketId), "depth-200", multiple],
    queryFn: ({ signal }) => venueService().book(marketId, 200, signal),
    // A new selection gets a fresh snapshot. Let offline reads reach the
    // inline recovery state instead of queuing them indefinitely.
    gcTime: 0,
    retry: false,
    networkMode: "always",
    meta: { errorShownInline: true },
    refetchInterval: 30_000,
  });
}
