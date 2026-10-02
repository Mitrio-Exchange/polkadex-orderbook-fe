import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS, defaultTicker } from "../constants";
import { useOrderbookService } from "../providers/public/orderbookServiceProvider/useOrderbookService";
import { engineOrderbookService } from "../utils/orderbookService";
import { decimalPlaces, getCurrentMarket } from "../helpers";
import { dayChange } from "../helpers/dayChange";

import { useRecentTrades } from "./useRecentTrades";

export function useTickers(defaultMarket?: string) {
  const { markets } = useOrderbookService();
  const currentMarket = getCurrentMarket(markets, defaultMarket || null);
  const { list: recentTrades } = useRecentTrades(currentMarket?.id as string);

  const shouldFetchTickers = Boolean(markets && markets?.length > 0);

  const { data: tickers, isLoading: isTickersLoading } = useQuery({
    queryKey: QUERY_KEYS.tickers(),
    enabled: shouldFetchTickers,
    queryFn: async () => {
      /*
        allSettled, not all: with Promise.all one market whose ticker fails
        (new listing, no trades, a 500) failed the whole query, and EVERY
        market lost its price and change. Now that market alone is absent.
      */
      const settled = await Promise.allSettled(
        markets.map(({ id }) => engineOrderbookService.query.getTicker(id))
      );
      const tickersData = settled.flatMap((r) =>
        r.status === "fulfilled" && r.value ? [r.value] : []
      );

      return tickersData.map((item) => {
        const market = markets?.find((market) => market.id === item.market);
        const pricePrecision = decimalPlaces(market?.price_tick_size || 0);
        return {
          ...item,
          ...dayChange(item.open, item.close, pricePrecision),
        };
      });
    },
    refetchOnMount: false,
  });

  const currentTicker = useMemo(() => {
    const currentTickerSelected = tickers?.find(
      (x) => x.market === defaultMarket
    );
    if (!currentTickerSelected) {
      // Unknown, not flat: no ticker means no change figure (learnings 1.4).
      return {
        ...defaultTicker,
        priceChange24Hr: null,
        priceChangePercent24Hr: null,
      };
    }
    return {
      ...currentTickerSelected,
      currentPrice:
        currentTickerSelected.currentPrice || recentTrades.at(0)?.price || 0,
    };
  }, [defaultMarket, recentTrades, tickers]);

  return {
    tickers: tickers ?? [],
    tickerLoading: isTickersLoading,
    currentTicker,
  };
}
