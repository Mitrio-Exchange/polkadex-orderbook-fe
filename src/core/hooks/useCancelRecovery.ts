import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { CANCEL_JOURNAL_EVENT, type CancelAttempt, type CancelCheck } from "@/venue/cancelJournal";
import { venueService } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

type Action = { request?: CancelAttempt; kind: "check" | "acknowledge" | "settle"; identity: string; id: string; busy: boolean; failed: boolean; result?: CancelCheck };
export function useCancelRecovery(disabled = false) {
  const trader = useTrader();
  const config = venueConfig.ok ? venueConfig.config : null;
  const scope = ["venue", "cancelAttempts", config?.genesisHash, config?.venueId, trader.mainAddress];
  const identity = JSON.stringify([...scope, config?.gatewayUrl, trader.tradeAddress]);
  const enabled = !!trader.mainAddress && !!config;
  const query = useQuery({ queryKey: scope, enabled, retry: false, gcTime: 0, staleTime: 0, networkMode: "always",
    queryFn: () => venueService().account(trader).cancelAttempts() });
  const [action, setAction] = useState<Action | null>(null);
  /** What the last settled request came to. Its row is gone, so this is said on its own. */
  const [settled, setSettled] = useState<"allowed" | "closed" | null>(null);
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const pair = trader.pair();
  const live = useRef({ identity, disabled, pair, epoch: 0 });
  if (live.current.identity !== identity || live.current.disabled !== disabled || live.current.pair !== pair)
    live.current = { identity, disabled, pair, epoch: live.current.epoch + 1 };
  const epoch = live.current.epoch;
  useEffect(() => {
    mounted.current = true;
    setAction(null); setSettled(null);
    return () => { mounted.current = false; active.current?.abort(); active.current = null; };
  }, [identity, disabled, pair]);
  // A storage update can replace the request even while its read is pending.
  const obsolete = !!action && action.kind !== "acknowledge" && (query.isError || !query.data?.some(row =>
    !row.acknowledged && row.state === "pending" && row.id === action.id &&
    row.orderId === action.request?.orderId && row.createdAt === action.request.createdAt));
  useLayoutEffect(() => {
    if (!obsolete) return;
    active.current?.abort();
    active.current = null;
    setAction(null);
  }, [obsolete]);
  const refresh = query.refetch;
  useEffect(() => {
    if (!enabled) return;
    const update = () => { void refresh(); };
    window.addEventListener("storage", update); window.addEventListener(CANCEL_JOURNAL_EVENT, update);
    return () => { window.removeEventListener("storage", update); window.removeEventListener(CANCEL_JOURNAL_EVENT, update); };
  }, [enabled, identity, refresh]);
  const run = async (id: string, kind: Action["kind"]) => {
    if (!mounted.current || !enabled || live.current.disabled || live.current.epoch !== epoch || active.current) return;
    const request = query.data?.find(row => row.id === id);
    const stop = new AbortController(); active.current = stop;
    setAction({ kind, identity, id, request, busy: true, failed: false }); setSettled(null);
    try {
      const account = venueService().account(trader);
      const result = kind === "check" ? await account.checkCancelAttempt(id, stop.signal)
        : kind === "settle" ? await account.settleCancelAttempt(id, stop.signal) : undefined;
      if (kind === "acknowledge") await account.acknowledgeCancelAttempt(id);
      if (!stop.signal.aborted && mounted.current && live.current.identity === identity) {
        setAction({ kind, identity, id, request, busy: false, failed: false, result });
        if (kind === "settle" && result) setSettled(result.state === "waiting" ? "allowed" : result.ended ? "closed" : null);
        await refresh();
      }
    } catch {
      if (!stop.signal.aborted && mounted.current && live.current.identity === identity) setAction({ kind, identity, id, request, busy: false, failed: true });
    } finally { if (active.current === stop) active.current = null; }
  };
  return {
    epoch, attempts: enabled ? query.data ?? [] : [], loading: enabled && query.isPending, failed: enabled && query.isError,
    action: !disabled && !obsolete && action?.identity === identity ? action : null,
    check: (id: string) => run(id, "check"), acknowledge: (id: string) => run(id, "acknowledge"),
    settled: disabled ? null : settled, settle: (id: string) => run(id, "settle"), refresh,
  };
}
