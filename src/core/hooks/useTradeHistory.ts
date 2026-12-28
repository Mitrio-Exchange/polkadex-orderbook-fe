import { useMemo } from "react";
import { Ifilters } from "@orderbook/core/providers/types";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useInfiniteQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";
import { useSessionProvider } from "../providers/user/sessionProvider";

import { historyRangePage, retryRead, useTrader } from "./venueQueries";

export function useTradeHistory(
  rowsPerPage: number,
  filters?: Ifilters,
  basedOnFundingAccount?: boolean
) {
  const {
    selectedAddresses: { tradeAddress, mainAddress },
  } = useProfile();
  const { dateFrom, dateTo } = useSessionProvider();
  const trader = useTrader();

  const address = useMemo(
    () => (basedOnFundingAccount ? mainAddress : tradeAddress),
    [basedOnFundingAccount, mainAddress, tradeAddress]
  );

  const shouldFetchTradeHistory = address?.length > 0;

  const {
    data,
    isPaused,
    fetchNextPage: onFetchNextPage,
    isLoading: fetching,
    hasNextPage,
    error,
    isFetchingNextPage,
  } = useInfiniteQuery({
    // A device key can be selected for different funding wallets. The service reads the wallet's fills.
    queryKey: [...QUERY_KEYS.tradeHistory(
      dateFrom,
      dateTo,
      address,
      rowsPerPage,
      basedOnFundingAccount
    ), mainAddress],
    enabled: shouldFetchTradeHistory,
    // venue api.md §9: the account's recent fills arrive whole, so there is one page and no token.
    queryFn: async () => historyRangePage(await venueService().account(trader).trades(), dateFrom, dateTo),
    retry: retryRead,
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => {
      // If the last page contains nextToken as null, don't fetch the next page
      if (!lastPage.nextToken) {
        return undefined;
      }
      return lastPage.nextToken;
    },
  });

  const list = useMemo(() => {
    const tradeHistory = data?.pages?.flatMap((page) => page.data) ?? [];
    return tradeHistory.sort((a, b) => {
      const timestampA = new Date(a.timestamp).getTime() || 0;
      const timestampB = new Date(b.timestamp).getTime() || 0;
      return timestampB - timestampA;
    });
  }, [data?.pages]);

  const updatedTradeList = useMemo(() => {
    let tradeHistoryList = list.filter((item) => !item.isReverted);

    if (filters?.showReverted) {
      tradeHistoryList = list.filter((item) => item.isReverted);
    }

    if (filters?.onlyBuy) {
      tradeHistoryList = tradeHistoryList.filter(
        (data) => data.side?.toUpperCase() === "BID"
      );
    } else if (filters?.onlySell) {
      tradeHistoryList = tradeHistoryList.filter(
        (data) => data.side.toUpperCase() === "ASK"
      );
    }

    return tradeHistoryList;
  }, [filters?.onlyBuy, filters?.onlySell, filters?.showReverted, list]);

  return {
    observedDates: data?.pages[0]?.observedDates,
    hasUndated: data?.pages[0]?.hasUndated,
    checkedAt: data?.pages[0]?.checkedAt,
    trades: updatedTradeList,
    waitingForConnection: isPaused && !data,
    isLoading: fetching,
    hasNextPage,
    // consumers render this directly, so surface the message (not the Error)
    error: error?.message ?? "",
    // Explicit boolean, not `!!error`. A caller deriving failure from the
    // message has to remember that "" means success, and the one who forgets
    // renders a failed read as an empty list - rule 3, the defect this whole
    // list-state machinery exists to prevent.
    isError: Boolean(error),
    onFetchNextPage,
    isFetchingNextPage,
  };
}
