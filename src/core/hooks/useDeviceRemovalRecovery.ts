import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { sameAccount } from "@/venue/codec";
import { DEVICE_REMOVAL_EVENT, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { venueService } from "../utils/orderbookService/venue/service";
import { useProfile } from "../providers/user/profile";
import { refreshAccounts } from "./venueQueries";

const scope = venueConfig.ok ? [venueConfig.config.genesisHash, venueConfig.config.venueId] : ["invalid"];
export const removalQueryKey = (main: string) => ["venue", "deviceRemoval", ...scope, main];
const matches = (a: string | undefined, b: string) => { try { return !!a && sameAccount(a, b); } catch { return false; } };

// A late result must not clear the trading selection of a newly selected wallet.
export const useRemovalCompletion = () => {
  const profile = useProfile();
  const current = useRef(profile);
  current.current = profile;
  return (attempt: RemovalAttempt) => {
    if (attempt.state !== "confirmed") return;
    venueService().forget(attempt.proxy);
    const selected = current.current.selectedAddresses;
    if (matches(selected.mainAddress, attempt.main) && matches(selected.tradeAddress, attempt.proxy)) {
      current.current.onUserResetTradingAddress();
    }
  };
};

export function useDeviceRemovalRecovery(main: string) {
  const client = useQueryClient();
  const complete = useRemovalCompletion();
  const query = useQuery({ queryKey: removalQueryKey(main), enabled: !!main,
    queryFn: () => venueService().deviceRemoval(main).read(), retry: false, gcTime: 0, staleTime: 0,
    refetchOnWindowFocus: "always" });
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: removalQueryKey(main) }); };
    window.addEventListener("storage", refresh);
    window.addEventListener(DEVICE_REMOVAL_EVENT, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(DEVICE_REMOVAL_EVENT, refresh); };
  }, [client, main]);
  const action = useMutation({
    mutationFn: async (job: { main: string; hash: string; kind: "check" | "done" }) => {
      const removal = venueService().deviceRemoval(job.main);
      return job.kind === "check" ? removal.check(job.hash) : removal.acknowledge(job.hash);
    },
    onSuccess: (result) => { if (result) complete(result); },
    onSettled: async (_result, _error, job) => {
      await Promise.all([client.invalidateQueries({ queryKey: removalQueryKey(job.main) }), refreshAccounts(client)]);
    },
  });
  const current = action.variables?.main === main;
  return {
    attempt: query.isError ? null : query.data ?? null,
    loading: !!main && query.isPending,
    failed: query.isError,
    busy: current && action.isPending,
    checkFailed: current && action.isError,
    refresh: query.refetch,
    check: (hash: string) => action.mutateAsync({ main, hash, kind: "check" }),
    acknowledge: (hash: string) => action.mutateAsync({ main, hash, kind: "done" }),
  };
}
