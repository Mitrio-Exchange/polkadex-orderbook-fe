import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";

export const useSingleProxyAccount = (mainAccount: string) => {
  const { data, isLoading, isSuccess, isFetching } = useQuery({
    queryKey: QUERY_KEYS.singleProxyAccounts(mainAccount),
    enabled: !!mainAccount,
    // The chain's record of this account's trading keys (the settlement pallet's Accounts).
    queryFn: () => venueService().tradingAccounts(mainAccount),
  });

  return {
    mainProxiesAccounts: data || [],
    mainProxiesLoading: isLoading && isFetching,
    mainProxiesSuccess: isSuccess,
  };
};
