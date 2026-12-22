import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { CANCEL_JOURNAL_EVENT, type CancelCheck } from "@/venue/cancelJournal";
import { venueService } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

type Action = { kind: "check" | "acknowledge"; identity: string; id: string; busy: boolean; failed: boolean; result?: CancelCheck };
export function useCancelRecovery(disabled = false) {
  const trader = useTrader();
  const config = venueConfig.ok ? venueConfig.config : null;
  const scope = ["venue", "cancelAttempts", config?.genesisHash, config?.venueId, trader.mainAddress];
  const identity = JSON.stringify([...scope, config?.gatewayUrl, trader.tradeAddress]);
  const enabled = !!trader.mainAddress && !!config;
  const query = useQuery({ queryKey: scope, enabled, retry: false, gcTime: 0, staleTime: 0, networkMode: "always",
    queryFn: () => venueService().account(trader).cancelAttempts() });
  const [action, setAction] = useState<Action | null>(null);
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const pair = trader.pair();
  const live = useRef({ identity, disabled, pair, epoch: 0 });
  if (live.current.identity !== identity || live.current.disabled !== disabled || live.current.pair !== pair)
    live.current = { identity, disabled, pair, epoch: live.current.epoch + 1 };
  const epoch = live.current.epoch;
  useEffect(() => {
    mounted.current = true;
    setAction(null);
    return () => { mounted.current = false; active.current?.abort(); active.current = null; };
  }, [identity, disabled, pair]);
  const refresh = query.refetch;
  useEffect(() => {
    if (!enabled) return;
    const update = () => { void refresh(); };
    window.addEventListener("storage", update); window.addEventListener(CANCEL_JOURNAL_EVENT, update);
    return () => { window.removeEventListener("storage", update); window.removeEventListener(CANCEL_JOURNAL_EVENT, update); };
  }, [enabled, identity, refresh]);
  const run = async (id: string, kind: Action["kind"]) => {
    if (!mounted.current || !enabled || live.current.disabled || live.current.epoch !== epoch || active.current) return;
    const stop = new AbortController(); active.current = stop;
    setAction({ kind, identity, id, busy: true, failed: false });
    try {
      const account = venueService().account(trader);
      const result = kind === "check" ? await account.checkCancelAttempt(id, stop.signal) : undefined;
      if (kind === "acknowledge") await account.acknowledgeCancelAttempt(id);
      if (!stop.signal.aborted && mounted.current && live.current.identity === identity) {
        setAction({ kind, identity, id, busy: false, failed: false, result }); await refresh();
      }
    } catch {
      if (!stop.signal.aborted && mounted.current && live.current.identity === identity) setAction({ kind, identity, id, busy: false, failed: true });
    } finally { if (active.current === stop) active.current = null; }
  };
  return {
    epoch, attempts: enabled ? query.data ?? [] : [], loading: enabled && query.isPending, failed: enabled && query.isError,
    action: !disabled && action?.identity === identity ? action : null,
    check: (id: string) => run(id, "check"), acknowledge: (id: string) => run(id, "acknowledge"), refresh,
  };
}
