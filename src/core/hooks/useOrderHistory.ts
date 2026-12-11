import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";

import { Ifilters } from "../providers/types";
import { sortOrdersDescendingTime } from "../helpers";
import { QUERY_KEYS } from "../constants";
import { useProfile } from "../providers/user/profile";
import { useSessionProvider } from "../providers/user/sessionProvider";
import { venueService } from "../utils/orderbookService/venue/service";

import { historyRangePage, retryRead, useTrader } from "./venueQueries";

export const useOrderHistory = (
  rowsPerPage: number,
  filters?: Ifilters,
  basedOnFundingAccount?: boolean
) => {
  const {
    selectedAddresses: { tradeAddress, mainAddress },
  } = useProfile();
  const { dateFrom, dateTo } = useSessionProvider();
  const trader = useTrader();

  const address = useMemo(
    () => (basedOnFundingAccount ? mainAddress : tradeAddress),
    [basedOnFundingAccount, mainAddress, tradeAddress]
  );

  const shouldFetchOrderHistory = address?.length > 0;

  const {
    data: orderHistoryList,
    fetchNextPage: fetchNextOrderHistoryPage,
    isPaused,
    isLoading: isOrderHistoryLoading,
    hasNextPage: hasNextOrderHistoryPage,
    error: orderHistoryError,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [...QUERY_KEYS.orderHistory(
      dateFrom,
      dateTo,
      address,
      rowsPerPage,
      basedOnFundingAccount
    ), mainAddress],
    enabled: shouldFetchOrderHistory,
    // venue api.md §9: the account's newest orders arrive whole, so there is one page and no token.
    queryFn: async () => historyRangePage((await venueService().account(trader).orders()).history, dateFrom, dateTo),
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

  const orderHistory = useMemo(
    () =>
      sortOrdersDescendingTime(
        orderHistoryList?.pages.flatMap((page) => page.data) ?? []
      ),
    [orderHistoryList?.pages]
  );

  const filteredOrderHistory = useMemo(() => {
    let orderHistoryList = orderHistory.filter(
      (item) => !item.isReverted && item.status !== "OPEN"
    );

    if (filters?.showReverted) {
      orderHistoryList = orderHistory.filter((item) => item.isReverted);
    }

    if (filters?.onlyBuy && filters.onlySell) {
      // Nothing to do
    } else if (filters?.onlyBuy) {
      orderHistoryList = orderHistoryList.filter(
        (data) => data.side?.toUpperCase() === "BID"
      );
    } else if (filters?.onlySell) {
      orderHistoryList = orderHistoryList.filter(
        (data) => data.side.toUpperCase() === "ASK"
      );
    }

    const acceptedStatus = {
      "all orders": "all",
      pending: "open",
      completed: "closed",
    };

    const status = filters?.status?.toLowerCase();
    const filterStatus =
      acceptedStatus[status as keyof typeof acceptedStatus] ?? status;

    if (filterStatus && filterStatus !== Object.values(acceptedStatus)[0]) {
      orderHistoryList = orderHistoryList.filter((item) => {
        return item.status.toLowerCase() === filterStatus;
      });
    }

    return orderHistoryList;
  }, [
    filters?.onlyBuy,
    filters?.onlySell,
    filters?.showReverted,
    filters?.status,
    orderHistory,
  ]);

  return {
    observedDates: orderHistoryList?.pages[0]?.observedDates,
    hasUndated: orderHistoryList?.pages[0]?.hasUndated,
    checkedAt: orderHistoryList?.pages[0]?.checkedAt,
    orderHistory: filteredOrderHistory,
    waitingForConnection: isPaused && !orderHistoryList,
    isLoading: isOrderHistoryLoading,
    hasNextPage: hasNextOrderHistoryPage,
    onFetchNextPage: fetchNextOrderHistoryPage,
    // consumers render this directly, so surface the message (not the Error)
    error: orderHistoryError?.message ?? "",
    // Explicit boolean, not `!!error`. A caller deriving failure from the
    // message has to remember that "" means success, and the one who forgets
    // renders a failed read as an empty list - rule 3, the defect this whole
    // list-state machinery exists to prevent.
    isError: Boolean(orderHistoryError),
    isFetchingNextPage,
  };
};
