import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ORDER_JOURNAL_EVENT } from "@/venue/orderJournal";
import { venueConfig } from "@/config/venue";
import { venueService, type Trader } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

const scope = venueConfig.ok ? [venueConfig.config.genesisHash, venueConfig.config.venueId] : ["invalid"];
const queryKey = (main: string) => ["venue", "orderAttempt", ...scope, main];

export function useOrderRecovery() {
  const trader = useTrader();
  const client = useQueryClient();
  const enabled = !!trader.mainAddress;
  const query = useQuery({
    queryKey: queryKey(trader.mainAddress), enabled, retry: false,
    queryFn: () => venueService().account(trader).orderAttempt(),
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { void client.invalidateQueries({ queryKey: queryKey(trader.mainAddress) }); };
    window.addEventListener("storage", refresh);
    window.addEventListener(ORDER_JOURNAL_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(ORDER_JOURNAL_EVENT, refresh);
    };
  }, [client, enabled, trader.mainAddress]);

  const action = useMutation({
    mutationFn: async (job: { trader: Trader; id: string; kind: "check" | "acknowledge" }) => {
      const account = venueService().account(job.trader);
      return job.kind === "check" ? account.checkOrderAttempt(job.id) : account.acknowledgeOrderAttempt(job.id);
    },
    onSettled: (_result, _error, job) => client.invalidateQueries({ queryKey: queryKey(job.trader.mainAddress) }),
  });
  const job = action.variables;
  const currentAction = !!job && job.trader.mainAddress === trader.mainAddress &&
    job.id === query.data?.body.client_id && job.kind === (query.data.state === "pending" ? "check" : "acknowledge");
  return {
    attempt: enabled && !query.data?.acknowledged ? query.data ?? null : null,
    loading: enabled && query.isPending,
    failed: enabled && query.isError,
    checking: currentAction && action.isPending,
    checkFailed: currentAction && action.isError,
    check: (id: string) => action.mutateAsync({ trader, id, kind: "check" }),
    acknowledge: (id: string) => action.mutateAsync({ trader, id, kind: "acknowledge" }),
    refresh: query.refetch,
  };
}
