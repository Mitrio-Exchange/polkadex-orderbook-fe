import { createDeviceRemoval } from "@/lib/account/deviceRemoval";
import type { RecoveryConfig } from "@/lib/account/removalRecoveryFile";
import { removalNodeUrl } from "@/lib/account/removalNode";
import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { readDeviceLink } from "./deviceAccess";
import { connectRemovalNode, REMOVAL_NODE_TIMEOUT, type RemovalNodeConnection } from "./removalNodeConnection";

// Own one connection for one explicit, bounded search. Expose no signing or
// submission method, and write only through the existing locked public journal.
export const createRemovalNodeReader = (deps: {
  config: RecoveryConfig; main: string; url: string; signal: AbortSignal;
  connect?: typeof connectRemovalNode; storage?: Storage; lock?: Parameters<typeof createDeviceRemoval>[0]["lock"];
}) => {
  const url = removalNodeUrl(deps.url);
  const stop = new AbortController();
  const abort = () => stop.abort(deps.signal.reason);
  if (deps.signal.aborted) abort(); else deps.signal.addEventListener("abort", abort, { once: true });
  let connection: RemovalNodeConnection | undefined;
  let closing: Promise<void> | undefined;
  const removal = createDeviceRemoval({ config: deps.config, main: deps.main, storage: deps.storage, lock: deps.lock,
    prepare: async () => { throw new Error("Status readers cannot prepare transactions"); },
    read: async (proxy, request) => {
      stop.signal.throwIfAborted();
      connection ??= (deps.connect ?? connectRemovalNode)(url);
      const api = await connection.ready;
      stop.signal.throwIfAborted();
      return readDeviceLink(api, deps.config, deps.main, proxy, request, stop.signal);
    },
  });
  return {
    check: async (hash: string) => {
      stop.signal.throwIfAborted();
      let cancelled!: () => void;
      const cancellation = new Promise<never>((_, reject) => {
        cancelled = () => reject(stop.signal.reason);
        stop.signal.addEventListener("abort", cancelled, { once: true });
      });
      const timer = setTimeout(() => stop.abort(new VenueError({ kind: "network", message: T.nodeTimeout })), REMOVAL_NODE_TIMEOUT);
      try { return await Promise.race([removal.check(hash, stop.signal), cancellation]); }
      catch (error) {
        if (stop.signal.aborted) throw stop.signal.reason;
        if (error instanceof VenueError) throw error;
        throw new VenueError({ kind: "network", message: T.nodeFailed });
      } finally { clearTimeout(timer); stop.signal.removeEventListener("abort", cancelled); }
    },
    close: () => {
      stop.abort(); deps.signal.removeEventListener("abort", abort);
      return closing ??= Promise.resolve().then(() => connection?.disconnect()).catch(() => {
        throw new VenueError({ kind: "network", message: T.nodeClose });
      });
    },
  };
};
