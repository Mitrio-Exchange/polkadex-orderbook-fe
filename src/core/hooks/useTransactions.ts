import { ChangeEvent, useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { QUERY_KEYS } from "../constants";
import { MaybePaginated, Transaction } from "../utils/orderbookService";
import { venueService } from "../utils/orderbookService/venue/service";

import { retryRead, useTrader } from "./venueQueries";

const DEPOSIT = "DEPOSIT";
const WITHDRAW = "WITHDRAW";
const TRANSFER_REFRESH_MS = 30_000;

const page = (data: Transaction[]): MaybePaginated<Transaction[]> => ({ data, nextToken: null });

export function useTransactions() {
  const {
    selectedAddresses: { mainAddress, tradeAddress },
  } = useProfile();
  const trader = useTrader();

  const [filterBy, setFilterBy] = useState({
    type: "all",
    fieldValue: "",
  });

  // The deposits the settlement pallet still logs, and whether the venue has applied them
  // (venue api.md §11): the chain and /healthz, so no session is needed.
  const {
    data: depositTransactions,
    isLoading: isDepositLoading,
    isError: isDepositError,
  } = useQuery({
    queryKey: QUERY_KEYS.transactions(mainAddress, DEPOSIT),
    queryFn: async () => page(await venueService().account(trader).deposits()),
    enabled: Boolean(mainAddress?.length > 0),
    refetchInterval: TRANSFER_REFRESH_MS,
    retry: retryRead,
  });

  // The withdrawals stream's snapshot, each leaf's lane read on chain (venue api.md §7, §12). It
  // needs the trading key's session; without a trading account the list is unknown, not empty.
  const readsWithdrawals = Boolean(mainAddress?.length && tradeAddress?.length);
  const {
    data: withdrawTransactions,
    isLoading: isWithdrawLoading,
    isError: isWithdrawReadError,
  } = useQuery({
    queryKey: QUERY_KEYS.transactions(mainAddress, WITHDRAW),
    queryFn: async () => page(await venueService().account(trader).withdrawals()),
    enabled: readsWithdrawals,
    retry: retryRead,
    // A lane opens with the chain's blocks, not with a log entry, so look again.
    refetchInterval: TRANSFER_REFRESH_MS,
  });

  const getFilteredHistory = useCallback(
    (transactions?: MaybePaginated<Transaction[]>) => {
      const transactionsBydate =
        transactions?.data?.sort(
          (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
        ) ?? [];
      const txs = transactionsBydate?.reduce((pv: Transaction[], cv) => {
        if (
          mainAddress
            .toLowerCase()
            .includes(filterBy.fieldValue.toLowerCase()) &&
          (filterBy.type === "" ||
            filterBy.type === cv.txType.toLowerCase() ||
            filterBy.type === "all")
        ) {
          pv.push(cv);
        }
        return pv;
      }, []);
      return txs;
    },
    [filterBy.fieldValue, filterBy.type, mainAddress]
  );

  const deposits = useMemo(
    () => getFilteredHistory(depositTransactions),
    [depositTransactions, getFilteredHistory]
  );

  const withdrawalsList = useMemo(
    () => getFilteredHistory(withdrawTransactions),
    [getFilteredHistory, withdrawTransactions]
  );

  return {
    loading: isDepositLoading || isWithdrawLoading,
    isDepositLoading,
    isWithdrawLoading,
    // Failure was not surfaced at all, so a dead backend rendered as
    // "No deposits" - a claim about the user's account made from no
    // information. Reported per list: a withdrawals failure must not blank the
    // deposits tab, and vice versa.
    isDepositError,
    isWithdrawError: isWithdrawReadError || (Boolean(mainAddress?.length) && !readsWithdrawals),
    allWithdrawals: withdrawalsList,
    deposits,

    onChangeFilterByType: (value: string) =>
      setFilterBy({ ...filterBy, type: value }),
    onChangeSearch: (e: ChangeEvent<HTMLInputElement>) =>
      setFilterBy({ ...filterBy, fieldValue: e.target.value }),
  };
}
