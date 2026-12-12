import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { PublicTrade } from "@orderbook/core/utils/orderbookService";

import { QUERY_KEYS, RECENT_TRADES_LIMIT } from "../constants";
import { getIsDecreasingArray } from "../helpers";
import { venueService } from "../utils/orderbookService/venue/service";

export function useRecentTrades(market: string) {
  const { data: recentTradesList, isLoading, isFetching, isPaused, isError, refetch } = useQuery<PublicTrade[]>({
    queryKey: QUERY_KEYS.recentTrades(market),
    enabled: Boolean(market?.length > 0),
    queryFn: () => venueService().recentTrades(market, RECENT_TRADES_LIMIT),
    refetchOnMount: false,
    meta: { errorShownInline: true },
  });

  const isDecreasing = getIsDecreasingArray(recentTradesList ?? []);

  const currentTradePrice = useMemo(() => {
    if (!recentTradesList) return 0;
    return recentTradesList.length > 0 ? recentTradesList[0].price : 0;
  }, [recentTradesList]);

  const lastTradePrice = useMemo(() => {
    if (!recentTradesList) return 0;
    return recentTradesList.length > 1 ? recentTradesList[1].price : 0;
  }, [recentTradesList]);

  return {
    list: recentTradesList ?? [],
    // isLoading only: background refetches (isFetching) must not blank the
    // list behind a skeleton - that's the "data disappears" flicker when
    // hopping between markets.
    loading: isLoading,
    isFetching,
    isPaused,
    isError,
    refetch: () => market && !isPaused ? refetch({ cancelRefetch: false }) : undefined,
    isDecreasing,
    isPriceUp: currentTradePrice >= lastTradePrice,
  };
}
