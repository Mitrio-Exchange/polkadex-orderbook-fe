// What the venue hooks share: the selected trader, which reads are worth repeating, and what a
// transfer leaves stale (src/core/utils/orderbookService/venue).
import { useMemo } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { useUserAccounts } from "@aksumite/react-providers";

import { VenueError, isTransient } from "@/venue/errors";

import { useProfile } from "../providers/user/profile";
import { pairOrUndefined } from "../helpers/keyringPair";
import type { Trader } from "../utils/orderbookService/venue/service";

// The profile's accounts, with the trading key looked up only when a request is signed.
export const useTrader = (): Trader => {
  const { wallet } = useUserAccounts();
  const {
    selectedAddresses: { mainAddress, tradeAddress },
  } = useProfile();
  return useMemo(
    () => ({ mainAddress, tradeAddress, pair: () => pairOrUndefined(wallet, tradeAddress) }),
    [wallet, mainAddress, tradeAddress]
  );
};

// api.md §13: repeat what clears by itself; a locked key waits for its owner, not for a timer.
export const retryRead = (failures: number, error: Error): boolean =>
  failures < 3 && isTransient(error) && !(error instanceof VenueError && error.kind === "locked");

// A deposit, a withdrawal or a claim moves both balances and the account's transfers.
const AFTER_TRANSFER = new Set(["tradingBalances", "onChainBalances", "transactions"]);

export const refreshFunds = (queryClient: QueryClient): Promise<void> =>
  queryClient.invalidateQueries({ predicate: ({ queryKey }) => AFTER_TRANSFER.has(String(queryKey[1])) });

// The trading-account lists, after a key is added to or removed from the chain.
const ACCOUNT_LISTS = new Set(["proxyAccounts", "proxyAccount", "extensionAccountFromBrowserAccount", "deviceAccess"]);

export const refreshAccounts = (queryClient: QueryClient): Promise<void> =>
  queryClient.invalidateQueries({ predicate: ({ queryKey }) => ACCOUNT_LISTS.has(String(queryKey[1])) });

// Rows dated inside the session's range, as the engine's history reads were asked for.
export const within = <T extends { timestamp: Date }>(rows: T[], from: Date, to: Date): T[] =>
  rows.filter((row) => row.timestamp.getTime() >= from.getTime() && row.timestamp.getTime() <= to.getTime());

// The recent account history endpoints each return one page. Keep the range
// disclosure with that read so a later filter or account cannot inherit it.
export const historyRangePage = <T extends { timestamp: Date }>(rows: T[], from: Date, to: Date) => {
  let earliest = Infinity;
  let latest = -Infinity;
  const undated: T[] = [];
  for (const row of rows) {
    const time = row.timestamp.getTime();
    if (!Number.isFinite(time)) {
      undated.push(row);
      continue;
    }
    earliest = Math.min(earliest, time);
    latest = Math.max(latest, time);
  }
  return {
    // A record without a date may belong to these dates, so it is shown, and said to have none.
    data: [...within(rows, from, to), ...undated],
    hasUndated: undated.length > 0,
    observedDates: Number.isFinite(earliest)
      ? { earliest: new Date(earliest).toISOString(), latest: new Date(latest).toISOString() }
      : null,
    checkedAt: Date.now(),
    nextToken: null as string | null,
  };
};
