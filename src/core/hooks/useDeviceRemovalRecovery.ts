import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { venueConfig } from "@/config/venue";
import { sameAccount } from "@/venue/codec";
import { DEVICE_REMOVAL_EVENT, describeRemovalCheckError, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { venueService } from "../utils/orderbookService/venue/service";
import { useProfile } from "../providers/user/profile";
import { refreshAccounts } from "./venueQueries";
import { moreRemovalHistory, REMOVAL_SEARCH_PAGES } from "@/lib/account/removalHistory";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { parseRemovalRecovery } from "@/lib/account/removalRecoveryFile";
import { removalNodeUrl } from "@/lib/account/removalNode";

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
  type Job = { main: string; hash: string; stop?: AbortController } &
    ({ kind: "check"; nodeUrl?: string } | { kind: "done" } | { kind: "restore"; text: string });
  const active = useRef<Job | null>(null);
  const [stopped, setStopped] = useState<{ main: string; hash: string } | null>(null);
  const [closeError, setCloseError] = useState<{ main: string; hash: string } | null>(null);
  useEffect(() => () => {
    if (active.current?.main === main) { active.current.stop?.abort(); active.current = null; }
  }, [main]);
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
    mutationFn: async (job: Job) => {
      const removal = venueService().deviceRemoval(job.main);
      if (job.kind === "done") return removal.acknowledge(job.hash);
      let result: RemovalAttempt | undefined;
      let node: ReturnType<ReturnType<typeof venueService>["removalNode"]> | undefined;
      try {
        job.stop?.signal.throwIfAborted();
        if (job.kind === "restore") {
          result = await removal.restore(job.text);
          client.setQueryData(removalQueryKey(job.main), result);
        }
        if (job.kind === "check" && job.nodeUrl) node = venueService().removalNode(job.main, job.nodeUrl, job.stop!.signal);
        for (let page = 0; page < REMOVAL_SEARCH_PAGES; page++) {
          job.stop?.signal.throwIfAborted();
          result = node ? await node.check(job.hash) : await removal.check(job.hash, job.stop?.signal);
          job.stop?.signal.throwIfAborted();
          client.setQueryData(removalQueryKey(job.main), result);
          if (result.state !== "pending" || !moreRemovalHistory(result.history)) break;
          // Let the page paint progress and accept a Stop click between reads.
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
        return result;
      } catch (error) {
        if (job.stop?.signal.aborted) return;
        throw error;
      } finally {
        try { await node?.close(); }
        catch {
          // Closing a read connection cannot undo a proven chain result.
          // Show the cleanup problem separately and still complete that result.
          setCloseError({ main: job.main, hash: job.hash });
        }
      }
    },
    onSuccess: (result) => { if (result) complete(result); },
    onSettled: async (_result, _error, job) => {
      await Promise.all([client.invalidateQueries({ queryKey: removalQueryKey(job.main) }), refreshAccounts(client)]);
    },
  });
  const current = action.variables?.main === main;
  const currentRequest = current && action.variables?.hash === query.data?.hash;
  const nodeUrl = currentRequest && action.variables?.kind === "check" ? action.variables.nodeUrl : undefined;
  const closeFailed = closeError?.main === main && closeError.hash === query.data?.hash;
  const lookupError = currentRequest && action.isError ? describeRemovalCheckError(action.error, !!nodeUrl) : null;
  const search = (job: Job) => {
    if (active.current) return Promise.reject(new Error(T.checking));
    active.current = job; setStopped(null); setCloseError(null);
    return action.mutateAsync(job).finally(() => { if (active.current === job) active.current = null; });
  };
  return {
    attempt: query.isError ? null : query.data ?? null,
    loading: !!main && query.isPending,
    failed: query.isError,
    busy: current && action.isPending,
    checkFailed: closeFailed || !!lookupError,
    checkError: closeFailed ? [lookupError, T.nodeClose].filter(Boolean).join(" ") : lookupError ?? T.checkFailed,
    stopped: stopped?.main === main && stopped.hash === query.data?.hash,
    refresh: query.refetch,
    nodeHost: nodeUrl ? new URL(nodeUrl).host : null,
    check: (hash: string) => search({ main, hash, kind: "check", stop: new AbortController() }),
    checkAtNode: (hash: string, url: string) => search({ main, hash, kind: "check", nodeUrl: removalNodeUrl(url), stop: new AbortController() }),
    restore: (text: string) => search({ main, hash: parseRemovalRecovery(text).hash, text, kind: "restore", stop: new AbortController() }),
    exportFile: (hash: string) => venueService().deviceRemoval(main).exportFile(hash),
    stop: () => {
      const job = active.current;
      if (job?.main === main) { setStopped({ main, hash: job.hash }); job.stop?.abort(); }
    },
    acknowledge: (hash: string) => action.mutateAsync({ main, hash, kind: "done" }),
  };
}
