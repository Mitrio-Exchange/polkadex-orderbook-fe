import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { venueConfig } from "@/config/venue";
import type { DepositReceipt } from "@/lib/wallet/transferProgress";
import type { FundingContext } from "@/lib/wallet/fundingDraft";
import { venueService } from "../utils/orderbookService/venue/service";

export type DepositProgressTarget = FundingContext & { gatewayUrl: string; receipt: DepositReceipt };
export function useDepositProgress(target: DepositProgressTarget) {
  const { selectedAddresses: { mainAddress } } = useProfile();
  const config = venueConfig.ok ? venueConfig.config : null;
  const same = mainAddress === target.mainAddress && !!config && target.genesisHash === config.genesisHash &&
    target.venueId === config.venueId && target.pallet === config.pallet && target.gatewayUrl === config.gatewayUrl;
  const started = useRef(Date.now());
  const identity = JSON.stringify(target);
  const query = useQuery({
    queryKey: ["venue", "depositProgress", identity, same], enabled: same,
    queryFn: ({ signal }) => venueService().depositProgress(target.receipt.ingressNonce, signal),
    retry: false, staleTime: 0, gcTime: 0, networkMode: "always",
    refetchOnWindowFocus: false, refetchOnReconnect: false,
    refetchInterval: q => q.state.status === "success" && q.state.data === "waiting" && Date.now() - started.current < 60_000 ? 5_000 : false,
  });
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const live = useRef({ identity, same, checking: query.isFetching });
  live.current = { identity, same, checking: query.isFetching };
  const refresh = async () => {
    if (!mounted.current || !live.current.same || live.current.identity !== identity || live.current.checking) return;
    live.current.checking = true;
    try { await query.refetch(); } finally { live.current.checking = false; }
  };
  return { contextMismatch: !same, state: !same || query.isError ? "failed" : query.data ?? "waiting", checking: same && query.isFetching, refresh };
}
