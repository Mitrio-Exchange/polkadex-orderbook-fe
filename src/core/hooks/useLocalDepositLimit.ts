import { useQuery } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { useNativeApi } from "../providers/public/nativeApi";
import { readLocalDepositLimit } from "../utils/orderbookService/venue/localDepositLimit";

export function useLocalDepositLimit(main: string, assetId: string, requested: boolean) {
  const { api, connected } = useNativeApi();
  const config = venueConfig.ok ? venueConfig.config : null;
  const runtime = api?.runtimeVersion?.specVersion?.toString();
  const chainMatches = !!config && api?.genesisHash?.toHex().toLowerCase() === config.genesisHash.toLowerCase();
  const enabled = !!(requested && main.trim() && api && connected && api.isConnected !== false && chainMatches);
  const query = useQuery({
    queryKey: ["localDepositLimit", config?.genesisHash, config?.rpcUrl, runtime, main, assetId],
    enabled, retry: false, staleTime: 0, refetchInterval: 12_000,
    queryFn: ({ signal }) => readLocalDepositLimit(api!, main, assetId, signal),
  });
  // A failed refresh can retain cached data. It is not a fresh limit.
  const ready = enabled && query.isSuccess && !query.isFetching;
  return {
    limit: ready ? query.data : null,
    loading: enabled && query.isFetching,
    failed: requested && (!enabled || query.isError),
    canRefresh: enabled,
    refresh: () => enabled ? query.refetch({ cancelRefetch: false }) : Promise.resolve(null),
  };
}
