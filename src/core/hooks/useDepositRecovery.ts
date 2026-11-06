import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { DEPOSIT_RECOVERY_EVENT } from "@/lib/wallet/depositRecovery";
import { moreDepositHistory } from "@/lib/wallet/depositHistory";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { venueService } from "../utils/orderbookService/venue/service";

export function useDepositRecovery(main: string) {
  const client = useQueryClient();
  const config = venueConfig.ok ? venueConfig.config : null;
  const identity = JSON.stringify([main, config?.genesisHash, config?.venueId, config?.pallet]);
  const queryKey = ["venue", "depositRecovery", identity];
  const live = useRef(identity); live.current = identity;
  const mounted = useRef(false);
  const active = useRef<{ identity: string; stop: AbortController } | null>(null);
  const [state, setState] = useState({ identity, busy: false, stopped: false, error: "" });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current?.stop.abort(); active.current = null; };
  }, [identity]);
  const query = useQuery({ queryKey, enabled: !!main,
    queryFn: () => { if (!config) throw Error(T.readFailed); return venueService().depositRecovery(main).read(); },
    retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: "always", networkMode: "always" });
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ["venue", "depositRecovery", identity] }); };
    window.addEventListener("storage", refresh); window.addEventListener(DEPOSIT_RECOVERY_EVENT, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(DEPOSIT_RECOVERY_EVENT, refresh); };
  }, [identity, client]);
  const current = () => mounted.current && live.current === identity;
  const restore = async (text: string) => {
    if (!current()) throw Error(T.fileChanged);
    if (active.current) throw Error(T.otherTab);
    const job = { identity, stop: new AbortController() }; active.current = job;
    setState({ identity, busy: true, stopped: false, error: "" });
    try {
      const attempt = await venueService().depositRecovery(main).restore(text, job.stop.signal);
      job.stop.signal.throwIfAborted();
      if (current()) client.setQueryData(queryKey, attempt);
    } finally {
      if (active.current === job) active.current = null;
      if (current()) {
        setState(s => ({ ...s, busy: false }));
        void client.invalidateQueries({ queryKey });
      }
    }
  };
  const run = async (kind: "check" | "done", hash: string) => {
    if (!current() || active.current) return;
    const job = { identity, stop: new AbortController() }; active.current = job;
    setState({ identity, busy: true, stopped: false, error: "" });
    try {
      const recovery = venueService().depositRecovery(main);
      if (kind === "check") {
        for (let page = 0; page < 16; page++) {
          job.stop.signal.throwIfAborted();
          const attempt = await recovery.check(hash, job.stop.signal); job.stop.signal.throwIfAborted();
          if (current()) client.setQueryData(queryKey, attempt);
          if (attempt.outcome.state !== "unknown" || !moreDepositHistory(attempt.history)) break;
          // Each page is already persisted. Paint progress and allow Stop.
          await new Promise<void>(resolve => setTimeout(resolve, 0));
        }
      } else await recovery.acknowledge(hash);
    } catch (error) {
      if (current() && !job.stop.signal.aborted) setState(s => ({ ...s, error: kind === "check" ? T.checkFailed : error instanceof Error ? error.message : T.storageAfter }));
    } finally {
      if (active.current === job) active.current = null;
      if (current()) {
        setState(s => ({ ...s, busy: false }));
        void client.invalidateQueries({ queryKey });
      }
    }
  };
  return { main, attempt: query.isError ? null : query.data ?? null, loading: !!main && query.isPending, failed: query.isError,
    busy: state.identity === identity && state.busy, stopped: state.identity === identity && state.stopped,
    error: state.identity === identity ? state.error : "",
    restore,
    previewFile: (text: string) => {
      if (!current()) throw Error(T.fileChanged);
      return venueService().depositRecovery(main).previewFile(text);
    },
    exportFile: (hash: string) => {
      if (!current()) throw Error(T.fileChanged);
      return venueService().depositRecovery(main).exportFile(hash);
    },
    refresh: () => { if (current()) void query.refetch(); },
    check: (hash: string) => run("check", hash), acknowledge: (hash: string) => run("done", hash),
    stop: () => { if (current() && active.current?.identity === identity) {
      active.current.stop.abort(); setState(s => ({ ...s, stopped: true }));
    } },
  };
}
