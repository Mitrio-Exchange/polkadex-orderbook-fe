import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChangeEvent, useMemo, useState } from "react";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { BALANCE_MAX_AGE_MS, balanceReadStale, type BalanceReadState } from "@/lib/wallet/balanceFreshness";
import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";
import { useOrderbookService } from "../providers/public/orderbookServiceProvider/useOrderbookService";

import { useOnChainBalances } from "./useOnChainBalances";
import { useOnTheWay, type OnTheWayScope } from "./useOnTheWay";
import { matchTradingBalance } from "./matchTradingBalance";
import { retryRead, useTrader } from "./venueQueries";

const canRefreshBalance = (error: Error | null) => !error || retryRead(0, error);

export function useFunds({ onTheWay: scope = "none" }: { onTheWay?: OnTheWayScope } = {}) {
  const queryClient = useQueryClient();
  const { isReady, isError: catalogueFailed, assets: assetsList } = useOrderbookService();
  const {
    selectedAddresses: { mainAddress, tradeAddress },
  } = useProfile();
  const trader = useTrader();

  const isAssetsFetched = isReady;
  const [state, setState] = useState("");
  const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
    setState(e.target.value);

  // venue api.md §4: an account's balances are read through its trading key's session.
  const shouldFetchTradingBalance = Boolean(
    isAssetsFetched && mainAddress?.length && tradeAddress?.length
  );

  const {
    isLoading: isTradingBalanceLoading,
    isSuccess: isTradingBalanceSuccess,
    isStale: tradingStale,
    dataUpdatedAt: tradingUpdatedAt,
    isError: isTradingBalanceError,
    error: tradingBalanceError,
    refetch: refetchTradingBalance,
    data: tradingBalances,
  } = useQuery({
    queryKey: QUERY_KEYS.tradingBalances(mainAddress),
    queryFn: () => venueService().account(trader).balances(),
    enabled: shouldFetchTradingBalance,
    retry: retryRead,
    staleTime: BALANCE_MAX_AGE_MS,
    // Streams can be quiet when holdings stay unchanged. Refresh active tabs
    // before expiry, and wait for the user after a permanent device refusal.
    refetchInterval: query => canRefreshBalance(query.state.error) ? 30_000 : false,
    refetchOnWindowFocus: query => canRefreshBalance(query.state.error),
  });

  const onTheWay = useOnTheWay(scope, tradingBalances);

  const {
    onChainBalances,
    walletTotals,
    isOnChainBalanceLoading,
    isOnChainBalanceSuccess,
    isOnChainBalanceStale,
    isOnChainBalanceError,
  } = useOnChainBalances();

  const balances = useMemo(() => {
    if (!isAssetsFetched) return [];

    // One row for each coin ID, also when the coin list names it twice.
    const listed = new Set<string>();
    return assetsList.filter(({ id }) => !listed.has(id) && listed.add(id)).map((asset) => {
      const currentAssetId = asset.id;

      // Default Balance Object. Zero only once the read has said so: an unread balance is
      // unknown (NaN), never a 0 nobody measured.
      const unread = tradingBalances ? 0 : Number.NaN;
      const defaultBalance = {
        asset,
        reserved: unread,
        free: unread,
        onChainBalance: "",
      };

      // Get trading balance object for current assetId
      //
      // The miss here was `return {}` for a balance with no asset. `find` tests
      // the RETURN VALUE for truthiness, and `{}` is truthy - so a single
      // malformed entry anywhere in the list matched EVERY lookup, and `find`
      // returned that one entry for every asset id queried. Since the result is
      // spread over the defaults below, every asset in the app would then report
      // the same free/reserved pair: identical balances across unrelated tokens,
      // which reads as "the balances are wrong" because they are.
      //
      // It only fires when a balance arrives whose asset did not resolve
      // against assetsList - the same unresolvable-asset condition the venue
      // service handles for markets - so it is data-dependent and invisible
      // until it isn't.
      const tradingBalance = matchTradingBalance(
        tradingBalances,
        currentAssetId
      );

      // Get onChain balances for current assetId; "" until the chain has been read.
      const onChainBalance =
        onChainBalances?.get(currentAssetId)?.toString() ?? "";

      // Merge the data
      return {
        ...defaultBalance,
        ...tradingBalance,
        freeText: tradingBalance ? tradingBalance.freeText : tradingBalances ? "0" : undefined,
        reservedText: tradingBalance ? tradingBalance.reservedText : tradingBalances ? "0" : undefined,
        onChainBalance,
        walletTotalText: walletTotals?.get(currentAssetId),
      };
    });
  }, [isAssetsFetched, tradingBalances, onChainBalances, walletTotals, assetsList]);

  const getFreeProxyBalance = (assetId: string) => {
    const balance = balances?.find(
      (balance) => balance?.asset?.id?.toString() === assetId
    );
    if (!balance?.asset.id) return "0";
    return balance.free.toFixed(20);
  };

  // The venue chain's holdings are read together, so one asset's change reads them all again.
  const onChangeChainBalance = async (_assetId: string) => {
    await queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.onChainBalances(mainAddress),
    });
  };

  const walletState: BalanceReadState = !isAssetsFetched || !mainAddress ? "loading"
    : isOnChainBalanceError ? "failed" : !isOnChainBalanceSuccess ? "loading"
    : isOnChainBalanceStale ? "stale" : "ready";
  const tradingState: BalanceReadState = !shouldFetchTradingBalance ? "loading"
    : isTradingBalanceError ? "failed"
    : isTradingBalanceSuccess && balanceReadStale(tradingStale, tradingUpdatedAt) ? "stale"
    // A timed read keeps the last fresh amounts on the screen until it ends or they get old.
    : !isTradingBalanceSuccess ? "loading" : "ready";

  return {
    balances,
    assetsState: catalogueFailed ? "failed" as const : isReady ? "ready" as const : "loading" as const,
    loading: Boolean(
      (isTradingBalanceLoading || isOnChainBalanceLoading) &&
      mainAddress?.length
    ),
    success: isTradingBalanceSuccess || isOnChainBalanceSuccess,
    // Either read failing leaves its column unknown; the screen says so rather than list zeros.
    isError: isTradingBalanceError || isOnChainBalanceError,
    walletBalanceState: walletState,
    tradingBalanceState: tradingState,
    tradingBalanceError,
    refreshTradingBalance: async () => {
      if (!shouldFetchTradingBalance) return null;
      const read = await refetchTradingBalance();
      return read.isSuccess && read.fetchStatus === "idle" ? read.data : null;
    },
    onTheWay,
    getFreeProxyBalance,
    onChangeChainBalance,

    searchState: state,
    handleChange,
  };
}
