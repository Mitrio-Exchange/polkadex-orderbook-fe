import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { venueService } from "../utils/orderbookService/venue/service";
import { venueConfig } from "@/config/venue";
import { removalFeeFresh, REMOVAL_FEE_MAX_AGE_MS } from "@/lib/account/removalFee";

export function useRemovalFee(main: string, proxy: string, enabled: boolean) {
  const config = venueConfig.ok ? venueConfig.config : null;
  const query = useQuery({
    queryKey: ["venue", "removalFee", config?.genesisHash, config?.venueId, main, proxy],
    queryFn: () => venueService().removalFee(main, proxy),
    enabled, retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
  });
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = query.data && setTimeout(update, Math.max(0, query.data.quotedAt + REMOVAL_FEE_MAX_AGE_MS - Date.now()));
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [query.data]);
  return { ...query, fresh: enabled && removalFeeFresh(query.data) };
}
