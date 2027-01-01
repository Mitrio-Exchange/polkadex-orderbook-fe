import { useQuery } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { venueService } from "../utils/orderbookService/venue/service";

export const useDeviceAccess = (main: string, meta?: { errorShownInline: boolean }) => useQuery({
  meta,
  queryKey: ["venue", "deviceAccess", venueConfig.ok ? venueConfig.config.genesisHash : null,
    venueConfig.ok ? venueConfig.config.venueId : null, main],
  queryFn: () => venueService().deviceAccess(main),
  enabled: !!main,
  retry: false,
  staleTime: 0,
  gcTime: 0,
  refetchInterval: 30_000,
  refetchOnWindowFocus: "always",
});
