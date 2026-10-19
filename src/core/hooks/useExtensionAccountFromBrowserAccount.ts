import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";

export const useExtensionAccountFromBrowserAccount = (
  address: string,
  enabled = false
) => {
  const { isLoading, isSuccess, data, isError, isFetching } = useQuery({
    queryKey: QUERY_KEYS.extensionAccountFromBrowserAccount(address),
    // The chain's record of whose key this is (the settlement pallet's ProxyOwner).
    queryFn: () => venueService().fundingAccount(address),
    enabled: !!address && enabled,
  });

  return {
    isLoading: isLoading && isFetching,
    isSuccess,
    isError,
    data,
  };
};
