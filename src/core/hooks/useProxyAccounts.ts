import { useQuery } from "@tanstack/react-query";
import { ExtensionAccount } from "@aksumite/react-providers";

import { UserAddressTuple } from "../providers/user/profile";
import { QUERY_KEYS } from "../constants";
import { venueService } from "../utils/orderbookService/venue/service";

export const useProxyAccounts = (extensionAccounts: ExtensionAccount[]) => {
  const {
    data: proxiesAccounts,
    isError: proxiesHasError,
    isLoading: proxiesLoading,
    isSuccess: proxiesSuccess,
    isFetching,
    status: proxiesStatus,
  } = useQuery<UserAddressTuple[]>({
    queryKey: QUERY_KEYS.proxyAccounts(
      extensionAccounts.map(({ address }) => address)
    ),
    // Awaited, every account: a forEach with an async callback returned the list before any
    // account's keys were in it. The keys are the chain's (the settlement pallet's Accounts).
    queryFn: async () => {
      const lists = await Promise.all(
        extensionAccounts.map(async ({ address: mainAddress }) =>
          (await venueService().tradingAccounts(mainAddress)).map(
            (tradeAddress): UserAddressTuple => ({ mainAddress, tradeAddress })
          )
        )
      );
      return lists.flat();
    },
    enabled: !!extensionAccounts?.length,
  });

  return {
    allProxiesAccounts: proxiesAccounts || [],
    proxiesHasError,
    proxiesLoading: proxiesLoading && isFetching,
    proxiesSuccess,
    proxiesStatus,
  };
};
