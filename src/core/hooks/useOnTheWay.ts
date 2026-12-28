import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { BALANCE_MAX_AGE_MS } from "@/lib/wallet/balanceFreshness";
import { coinUnits } from "@/lib/wallet/exactCapacity";
import { onTheWay } from "@/lib/wallet/onTheWay";
import { QUERY_KEYS } from "../constants";
import type { Transaction } from "../utils/orderbookService";
import type { Balance } from "../utils/orderbookService/types";
import { depositsQuery, withdrawalsQuery } from "./useTransactions";
import { retryRead, useTrader } from "./venueQueries";

export type OnTheWayScope = "none" | "deposits" | "all";

// A read that failed for good, such as a locked key, waits for the user and not for a timer.
const again = (query: { state: { error: Error | null } }) =>
  !query.state.error || retryRead(0, query.state.error) ? 30_000 : false;

// A failed read, like a transfer, makes the reading before it old.
type Read = { data?: { data: Transaction[]; checkedAt: number }; isStale: boolean };
const rowsOf = ({ data, isStale }: Read) => {
  const age = Date.now() - (data?.checkedAt ?? NaN);
  return data && !isStale && age >= 0 && age < BALANCE_MAX_AGE_MS ? data.data : null;
};

// All of a coin at the exchange. Coins in waiting trades are the same coins.
const totals = (balances: readonly Balance[] | undefined) => balances && new Map(balances.map(({ asset, freeText, reservedText }) => {
  const free = coinUnits(freeText, asset?.decimal), reserved = coinUnits(reservedText, asset?.decimal);
  return [asset?.id, free === null || reserved === null ? null : free + reserved];
}));

/** What moves between the wallet and the exchange, per coin. Null: not read, so not known. */
export function useOnTheWay(scope: OnTheWayScope, balances?: readonly Balance[]) {
  const client = useQueryClient();
  const trader = useTrader();
  const { mainAddress, tradeAddress } = trader;
  const shared = { staleTime: BALANCE_MAX_AGE_MS, refetchInterval: again } as const;
  const depositRead = useQuery({ ...depositsQuery(trader), ...shared, enabled: scope !== "none" && Boolean(mainAddress) });
  const deposits = rowsOf(depositRead);
  const sends = rowsOf(useQuery({ ...withdrawalsQuery(trader), ...shared, enabled: scope === "all" && Boolean(mainAddress && tradeAddress) }));
  const pending = useMemo(() => deposits && scope !== "none" ? onTheWay(deposits, "deposit") : null, [deposits, scope]);
  const toWallet = useMemo(() => sends && scope === "all" ? onTheWay(sends, "withdrawal") : null, [sends, scope]);

  // The balance can hold a deposit before the deposits are read again. Then the reading is old.
  const now = useMemo(() => totals(balances), [balances]);
  const base = useRef<{ read: unknown; then: typeof now }>({ read: undefined, then: undefined });
  if (base.current.read !== depositRead.data) base.current = { read: depositRead.data, then: now };
  const outdated = Boolean(now && pending && [...pending.keys()].some(id => {
    const before = base.current.then ? base.current.then.get(id) ?? 0n : null, held = now.get(id) ?? 0n;
    return before === null || held > before;
  }));
  const toExchange = outdated ? null : pending;
  const readDeposits = depositRead.refetch;
  useEffect(() => { if (outdated) void readDeposits(); }, [outdated, readDeposits]);

  // Coins that arrive, or leave, change both balances. The transfers were read just now.
  const seen = useRef<Record<string, string>>({});
  useEffect(() => {
    let moved = false;
    for (const [side, coins] of Object.entries({ toExchange, toWallet })) {
      if (!coins) continue;
      const key = JSON.stringify([mainAddress, side]), now = JSON.stringify([...coins]);
      moved ||= key in seen.current && seen.current[key] !== now;
      seen.current[key] = now;
    }
    if (!moved) return;
    void client.invalidateQueries({ queryKey: QUERY_KEYS.tradingBalances(mainAddress) });
    void client.invalidateQueries({ queryKey: QUERY_KEYS.onChainBalances(mainAddress) });
  }, [client, mainAddress, toExchange, toWallet]);

  return { toExchange, toWallet, reading: depositRead.isFetching && !depositRead.isError };
}
