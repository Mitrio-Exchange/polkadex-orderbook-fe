import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { DEPOSIT_RECOVERY_EVENT } from "@/lib/wallet/depositRecovery";
import { moreDepositHistory } from "@/lib/wallet/depositHistory";
import { depositNodeError, depositNodeUrl } from "@/lib/wallet/depositNode";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { venueService } from "../utils/orderbookService/venue/service";

function dismissalError(error: unknown): string {
  const remedies = [T.otherTab, T.noLocks, T.readFailed, T.blocked];
  return remedies.find(text => error instanceof Error && error.message === text) ?? T.dismissFailed;
}

export function useDepositRecovery(main: string) {
  const client = useQueryClient();
  const config = venueConfig.ok ? venueConfig.config : null;
  const scope = JSON.stringify([main, config?.genesisHash, config?.venueId, config?.pallet]);
  // Reuse cached reads across visits, but never reuse callbacks or pending UI.
  const identity = useMemo(() => Symbol(scope), [scope]);
  const queryKey = ["venue", "depositRecovery", scope];
  const live = useRef(identity); live.current = identity;
  const mounted = useRef(false);
  const active = useRef<{ identity: symbol; stop: AbortController } | null>(null);
  const [state, setState] = useState({ identity, hash: null as string | null, busy: false, stopped: false, error: "", closeError: "", nodeHost: null as string | null });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current?.stop.abort(); active.current = null; };
  }, [identity]);
  const query = useQuery({ queryKey, enabled: !!main,
    queryFn: () => { if (!config) throw Error(T.readFailed); return venueService().depositRecovery(main).read(); },
    retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: "always", networkMode: "always" });
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ["venue", "depositRecovery", scope] }); };
    window.addEventListener("storage", refresh); window.addEventListener(DEPOSIT_RECOVERY_EVENT, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(DEPOSIT_RECOVERY_EVENT, refresh); };
  }, [scope, client]);
  const current = () => mounted.current && live.current === identity;
  const restore = async (text: string) => {
    if (!current()) throw Error(T.fileChanged);
    if (active.current) throw Error(T.otherTab);
    const job = { identity, stop: new AbortController() }; active.current = job;
    setState({ identity, hash: null, busy: true, stopped: false, error: "", closeError: "", nodeHost: null });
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
  const run = async (kind: "check" | "done", hash: string, url?: string) => {
    if (!current() || active.current) return;
    const job = { identity, stop: new AbortController() }; active.current = job;
    setState({ identity, hash, busy: true, stopped: false, error: "", closeError: "", nodeHost: null });
    let node: ReturnType<ReturnType<typeof venueService>["depositNode"]> | undefined;
    try {
      const recovery = venueService().depositRecovery(main);
      if (kind === "check") {
        if (url !== undefined) {
          const link = depositNodeUrl(url);
          setState(s => ({ ...s, nodeHost: new URL(link).host }));
          node = venueService().depositNode(main, link, job.stop.signal);
        }
        for (let page = 0; page < 16; page++) {
          job.stop.signal.throwIfAborted();
          const attempt = node ? await node.check(hash) : await recovery.check(hash, job.stop.signal); job.stop.signal.throwIfAborted();
          if (current()) client.setQueryData(queryKey, attempt);
          if (attempt.outcome.state !== "unknown" || !moreDepositHistory(attempt.history)) break;
          // Each page is already persisted. Paint progress and allow Stop.
          await new Promise<void>(resolve => setTimeout(resolve, 0));
        }
      } else await recovery.acknowledge(hash);
    } catch (error) {
      if (current() && !job.stop.signal.aborted) setState(s => ({ ...s, error: kind === "check"
        ? url !== undefined ? depositNodeError(error) : T.checkFailed
        : dismissalError(error) }));
    } finally {
      try { await node?.close(); }
      catch { if (current()) setState(s => ({ ...s, closeError: T.nodeClose })); }
      if (active.current === job) active.current = null;
      if (current()) {
        setState(s => ({ ...s, busy: false }));
        void client.invalidateQueries({ queryKey });
      }
    }
  };
  const sameResult = state.identity === identity && (state.hash === null || state.hash === query.data?.hash);
  return { main, attempt: query.isError ? null : query.data ?? null, loading: !!main && query.isPending, failed: query.isError,
    busy: state.identity === identity && state.busy, stopped: sameResult && state.stopped,
    error: sameResult ? state.error : "", closeError: sameResult ? state.closeError : "", nodeHost: sameResult ? state.nodeHost : null,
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
    checkAtNode: (hash: string, url: string) => run("check", hash, url),
    stop: () => { if (current() && active.current?.identity === identity) {
      active.current.stop.abort(); setState(s => ({ ...s, stopped: true }));
    } },
  };
}
