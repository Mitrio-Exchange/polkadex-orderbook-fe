import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

import { aboutTime } from "@/copy/wait";
import { venueService } from "../utils/orderbookService/venue/service";

/** Says in time how far behind a number of blocks is. Undefined while the network's block time is not known. */
export function useLagTime() {
  const { data: blockMs } = useQuery({
    queryKey: ["block-time"],
    queryFn: () => venueService().blockTimeMs(),
    staleTime: Infinity,
    refetchInterval: query => query.state.data ? false : 60_000,
    retry: false,
  });
  return useCallback((gap: bigint) => gap > 0n && blockMs ? aboutTime(Number(gap) * blockMs) : undefined, [blockMs]);
}
