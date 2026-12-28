import { ChangeEvent, useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { QUERY_KEYS } from "../constants";
import { MaybePaginated, Transaction } from "../utils/orderbookService";
import { venueService } from "../utils/orderbookService/venue/service";

import { retryRead, useTrader } from "./venueQueries";
import type { Trader } from "../utils/orderbookService/venue/service";

const DEPOSIT = "DEPOSIT";
const WITHDRAW = "WITHDRAW";
const TRANSFER_REFRESH_MS = 30_000;

const timeOf = (row: Transaction) => row.timestamp instanceof Date ? row.timestamp.getTime() : NaN;

const page = (data: Transaction[]) => ({ data, nextToken: null, checkedAt: Date.now() });

// The deposits the settlement pallet still logs, and whether the venue has applied them
// (venue api.md §11): the chain and /healthz, so no session is needed.
export const depositsQuery = (trader: Trader) => ({
  queryKey: QUERY_KEYS.transactions(trader.mainAddress, DEPOSIT),
  queryFn: async () => page(await venueService().account(trader).deposits()),
  retry: retryRead,
});

// The withdrawals stream's snapshot, each leaf's lane read on chain (venue api.md §7, §12). It
// needs the trading key's session; without a trading account the list is unknown, not empty.
export const withdrawalsQuery = (trader: Trader) => ({
  queryKey: QUERY_KEYS.transactions(trader.mainAddress, WITHDRAW),
  queryFn: async () => page(await venueService().account(trader).withdrawals()),
  retry: retryRead,
});

export function useTransactions() {
  const {
    selectedAddresses: { mainAddress, tradeAddress },
  } = useProfile();
  const trader = useTrader();

  const [filterBy, setFilterBy] = useState({
    type: "all",
    fieldValue: "",
  });

  const readsDeposits = Boolean(mainAddress?.length);
  const {
    data: depositTransactions,
    isPending: depositPending,
    isError: isDepositError,
  } = useQuery({
    ...depositsQuery(trader),
    enabled: readsDeposits,
    refetchInterval: TRANSFER_REFRESH_MS,
  });

  const readsWithdrawals = Boolean(mainAddress?.length && tradeAddress?.length);
  const {
    data: withdrawTransactions,
    isPending: withdrawPending,
    isError: isWithdrawReadError,
  } = useQuery({
    ...withdrawalsQuery(trader),
    enabled: readsWithdrawals,
    // A lane opens with the chain's blocks, not with a log entry, so look again.
    refetchInterval: TRANSFER_REFRESH_MS,
  });

  const getFilteredHistory = useCallback(
    (transactions?: MaybePaginated<Transaction[]>) => {
      if (!mainAddress?.toLowerCase().includes(filterBy.fieldValue.toLowerCase())) return [];
      const rows = (transactions?.data ?? []).filter(row =>
        !filterBy.type || filterBy.type === "all" || filterBy.type === row.txType.toLowerCase()
      );
      return rows.sort((a, b) => {
        const first = timeOf(a);
        const second = timeOf(b);
        if (Number.isNaN(first)) return Number.isNaN(second) ? 0 : 1;
        if (Number.isNaN(second)) return -1;
        return second - first;
      });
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

  // A first read can remain pending while offline. Disabled reads have their own account states.
  const isDepositLoading = readsDeposits && depositPending;
  const isWithdrawLoading = readsWithdrawals && withdrawPending;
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
    depositCheckedAt: depositTransactions?.checkedAt,
    withdrawCheckedAt: withdrawTransactions?.checkedAt,
    allWithdrawals: withdrawalsList,
    deposits,

    onChangeFilterByType: (value: string) =>
      setFilterBy({ ...filterBy, type: value }),
    onChangeSearch: (e: ChangeEvent<HTMLInputElement>) =>
      setFilterBy({ ...filterBy, fieldValue: e.target.value }),
  };
}
