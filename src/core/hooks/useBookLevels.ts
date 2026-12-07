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
export function useBookLevels(marketId: string | undefined) {
  const client = useQueryClient();
  const key = QUERY_KEYS.orderBook(marketId ?? "");
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      // [price, size] text in whole tokens, as the subscription provider writes it.
      const { bids, asks } = await venueService().book(marketId as string);
      bids.sort((a, b) => Number(a[0]) - Number(b[0]));
      asks.sort((a, b) => Number(a[0]) - Number(b[0]));
      return { bids, asks };
    },
    enabled: Boolean(marketId),
    refetchOnMount: false,
    refetchOnWindowFocus: "always",
    staleTime: BOOK_MAX_AGE_MS,
    // Subscribers showing an estimate need a render even when cached levels stay identical.
    notifyOnChangeProps: ["data", "dataUpdatedAt", "status", "isStale"],
    refetchInterval: 30 * 1000,
  });
  if (!data) return null;
  // A delayed unlock can resume before React renders a stream update or read failure.
  const readCurrent = () => {
    const state = client.getQueryState<typeof data>(key);
    const age = Date.now() - (state?.dataUpdatedAt ?? 0);
    return state?.status === "success" && !state.isInvalidated && age >= 0 && age < BOOK_MAX_AGE_MS ? state.data ?? null : null;
  };
  return { ...data, readCurrent };
}

/** The 20-level stream must never overwrite the 200-level display snapshot. */
export function useDepthBook(marketId: string) {
  return useQuery({
    queryKey: [...QUERY_KEYS.orderBook(marketId), "depth-200"],
    queryFn: () => venueService().book(marketId, 200),
    refetchInterval: 30_000,
  });
}
