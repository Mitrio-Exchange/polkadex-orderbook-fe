import { useQuery } from "@tanstack/react-query";

import { QUERY_KEYS } from "../constants";
import { engineOrderbookService } from "../utils/orderbookService";

export const useExtensionAccountFromBrowserAccount = (
  address: string,
  enabled = false
) => {
  const { isLoading, isSuccess, data, isError, isFetching } = useQuery({
    queryKey: QUERY_KEYS.extensionAccountFromBrowserAccount(address),
    queryFn: async () =>
      await engineOrderbookService.query.getFundingAddress(address),
    enabled: !!address && enabled,
  });

  return {
    isLoading: isLoading && isFetching,
    isSuccess,
    isError,
    data,
  };
};
