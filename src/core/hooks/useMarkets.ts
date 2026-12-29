import { ChangeEvent, useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { Market } from "@orderbook/core/utils/orderbookService";
import { getCurrentMarket, setToStorage } from "@orderbook/core/helpers";
import { defaultConfig } from "@orderbook/core/config";

import { LOCAL_STORAGE_ID } from "../constants";
import { useOrderbookService } from "../providers/public/orderbookServiceProvider/useOrderbookService";

import { useTickers } from "./useTickers";

export type InitialMarkets = {
  last: string | number | null;
  volume: string | number | null;
  price_change_percent: string;
  price_change_percent_num: number;
  isFavourite?: boolean;
} & Market;

export function useMarkets(market?: string) {
  const [fieldValue, setFieldValue] = useState({
    searchFieldValue: "",
    marketsTabsSelected: "All",
    showFavourite: false,
  });

  const router = useRouter();
  const { markets: data, isReady, isError, enable: retryMarkets } = useOrderbookService();
  const { favoriteMarkets, onUserFavoriteMarketPush } = useProfile();
  const { tickers: allMarketTickers, tickerLoading } = useTickers(market);

  const markets = useMemo(() => {
    return data?.filter(
      (market) =>
        !defaultConfig.blockedAssets.some(
          (item) => item === market.baseAsset.id
        ) &&
        !defaultConfig.blockedAssets.some(
          (item) => item === market.quoteAsset.id
        )
    );
  }, [data]);

  const currentMarket = useMemo(
    () => (market ? getCurrentMarket(markets, market) : undefined),
    [market, markets]
  );

  /**
   * @description Get the single market information for the current market
   *
   * @param {string} e - Get default value for the market
   * @returns - The single market information
   */

  /**
   * Filter markets by tokens name
   *
   * @param {string} e -  Search field value
   */
  const handleFieldChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFieldValue({ ...fieldValue, searchFieldValue: e.target.value });
  };

  const handleSelectedFavorite = (id: string) => {
    // this should dispatch an action to make store favorites to the dynamo db
    onUserFavoriteMarketPush(id.trim());
  };

  /**
   * Select Tab by pair name
   *
   * @param {string} e -  Search field value
   */
  const handleMarketsTabsSelected = (value: string) =>
    setFieldValue({ ...fieldValue, marketsTabsSelected: value });

  const handleShowFavourite = () =>
    setFieldValue({ ...fieldValue, showFavourite: !fieldValue.showFavourite });

  /**
   * @description Change to selected market
   *
   * @param {string} e -  Search field value
   * @returns {void} dispatch setCurrentMarket action
   */
  const handleChangeMarket = useCallback(
    (e: string, onClose: () => void): void => {
      const marketToSet = markets?.find((el) => el.name === e);
      if (marketToSet) {
        setToStorage(
          LOCAL_STORAGE_ID.DEFAULT_MARKET,
          JSON.stringify({
            id: marketToSet.id,
            name: `${
              marketToSet.baseAsset.ticker + marketToSet.quoteAsset.ticker
            }`,
          })
        );

        router.push(
          `${marketToSet.baseAsset.ticker + marketToSet.quoteAsset.ticker}`
        );

        onClose();
      }
    },
    [markets, router]
  );

  /*
    Every market with what its ticker says, unfiltered: what the screens list
    and look a market up in. `list` used to be the bare markets, so the markets
    page, the trade page's bar and the book's middle row showed no price for a
    market trading all day. An unpriced market's price and volume stay unknown
    (null, drawn as a hyphen), never 0.
  */
  const priced = useMemo(
    (): InitialMarkets[] =>
      markets.map((item) => {
        const ticker = allMarketTickers.find((val) => val.market === item.id);
        return {
          ...item,
          last: ticker?.closeText ?? ticker?.close ?? null,
          volume: ticker?.quoteVolume ?? null,
          // No ticker, or no computable change, is UNKNOWN: NaN here is rendered
          // as a hyphen by tickerChange.
          price_change_percent: ticker?.priceChangePercent24Hr?.toString() ?? "",
          price_change_percent_num:
            typeof ticker?.priceChangePercent24Hr === "number"
              ? ticker.priceChangePercent24Hr
              : Number.NaN,
          isFavourite: favoriteMarkets.includes(item.id),
        };
      }),
    [allMarketTickers, favoriteMarkets, markets]
  );

  /**
   * @description The priced markets, filtered by the search, tab and favourites
   */
  const marketTokens = useMemo((): InitialMarkets[] => {
    const initialMarkets: InitialMarkets[] = [];
    const allTickets = priced;
    const allFavoriteFilters = allTickets.filter((value) =>
      fieldValue.showFavourite
        ? value.isFavourite === fieldValue.showFavourite
        : value
    );
    return allFavoriteFilters.reduce((pv, cv) => {
      const names = cv.name.toLowerCase().split("/");
      if (
        cv.name
          .toLowerCase()
          .includes(fieldValue.searchFieldValue.toLowerCase()) &&
        (fieldValue.marketsTabsSelected === "" ||
          fieldValue.marketsTabsSelected.toLowerCase() === names[1] ||
          fieldValue.marketsTabsSelected.toLowerCase() === "all")
      ) {
        pv.push(cv);
      }
      return pv;
    }, initialMarkets);
  }, [
    fieldValue.marketsTabsSelected,
    fieldValue.searchFieldValue,
    fieldValue.showFavourite,
    priced,
  ]);

  /**
   * @description Return the market tickers
   *
   * @returns {string[]} Tickers name
   */
  // TODO: Add ticker types, ex. Fiat, Zones, Alts
  const marketTickers = markets.reduce(
    (pv: string[], cv: Market) => {
      const [, quote] = cv.name.split("/");
      if (pv.indexOf(quote) === -1) {
        pv.push(quote);
      }
      return pv;
    },
    ["All"]
  );

  return {
    handleFieldChange,
    handleMarketsTabsSelected,
    handleChangeMarket,
    handleShowFavourite,
    marketTokens,
    handleSelectedFavorite,
    marketTickers,
    fieldValue,
    currentTickerName: currentMarket?.name,
    currentTickerImg: currentMarket?.baseAsset.ticker,
    id: currentMarket?.id,

    list: priced,
    // `&& !isError` matters: without it a failed init stays "loading" forever,
    // because isReady never flips. That is the bug this pair of fields exists
    // to end - see the catch in the orderbook service provider.
    loading: !isReady && !isError,
    isError,
    retryMarkets,
    tickerLoading,
    // How many markets' tickers were read: none after a failed read, which a
    // screen must not take for a venue without 24-hour figures (#52).
    tickersRead: allMarketTickers.length,
  };
}
