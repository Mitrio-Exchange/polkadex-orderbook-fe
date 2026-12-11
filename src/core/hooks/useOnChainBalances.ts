import { useQuery } from "@tanstack/react-query";

import { BALANCE_MAX_AGE_MS, balanceReadStale } from "@/lib/wallet/balanceFreshness";
import { QUERY_KEYS } from "../constants";
import { useProfile } from "../providers/user/profile";
import { useOrderbookService } from "../providers/public/orderbookServiceProvider/useOrderbookService";
import { venueService } from "../utils/orderbookService/venue/service";

// What the funding account holds on the chain the venue settles on (VENUE_RPC_URL), per asset id.
export const useOnChainBalances = () => {
  const { isReady } = useOrderbookService();
  const {
    selectedAddresses: { mainAddress },
  } = useProfile();

  const shouldFetchChainBalance = Boolean(mainAddress?.length && isReady);

  const {
    isLoading,
    isSuccess,
    isStale,
    dataUpdatedAt,
    data: onChainBalances,
    isError,
    status,
  } = useQuery({
    queryKey: QUERY_KEYS.onChainBalances(mainAddress),
    queryFn: () => venueService().holdings(mainAddress),
    enabled: shouldFetchChainBalance,
    staleTime: BALANCE_MAX_AGE_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: true,
    refetchInterval: 12 * 1000,
  });

  return {
    isOnChainBalanceLoading: isLoading,
    isOnChainBalanceSuccess: isSuccess,
    isOnChainBalanceStale: balanceReadStale(isStale, dataUpdatedAt),
    onChainBalances: onChainBalances,
    isOnChainBalanceError: isError,
    onChainBalanceStatus: status,
  };
};
