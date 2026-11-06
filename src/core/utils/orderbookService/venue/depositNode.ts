import { createDepositRecovery, type DepositConfig } from "@/lib/wallet/depositRecovery";
import { depositNodeError, depositNodeUrl } from "@/lib/wallet/depositNode";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { readDepositReceipt } from "./depositRecovery";
import { connectRecoveryNode, RECOVERY_NODE_TIMEOUT, type RecoveryNodeConnection } from "./recoveryNodeConnection";
import { transferDeadline } from "./transferDeadline";

export const DEPOSIT_NODE_TIMEOUT = RECOVERY_NODE_TIMEOUT;
export const DEPOSIT_NODE_CLOSE_TIMEOUT = 5_000;

// One isolated connection per user action. All results still pass through the
// existing identity/receipt checks and the shared, locked public journal.
export function createDepositNodeReader(deps: {
  config: DepositConfig; main: string; url: string; signal: AbortSignal;
  connect?: typeof connectRecoveryNode; storage?: Storage; lock?: Parameters<typeof createDepositRecovery>[0]["lock"];
}) {
  const url = depositNodeUrl(deps.url);
  const stop = new AbortController();
  let connection: RecoveryNodeConnection | undefined;
  let closing: Promise<void> | undefined;
  const recovery = createDepositRecovery({ main: deps.main, config: deps.config, storage: deps.storage, lock: deps.lock,
    lookup: async (attempt, signal) => {
      signal?.throwIfAborted();
      connection ??= (deps.connect ?? connectRecoveryNode)(url);
      // Race readiness itself, so Stop releases the journal lock even if the
      // provider never resolves. Late readiness cannot begin any chain read.
      const api = await transferDeadline(() => connection!.ready, DEPOSIT_NODE_TIMEOUT, signal);
      signal?.throwIfAborted();
      return readDepositReceipt(api, deps.config, attempt, signal);
    },
  });
  const abort = () => stop.abort(deps.signal.reason);
  if (deps.signal.aborted) abort(); else deps.signal.addEventListener("abort", abort, { once: true });
  return {
    check: async (hash: string) => {
      stop.signal.throwIfAborted();
      const timer = setTimeout(() => stop.abort(Error(T.nodeTimeout)), DEPOSIT_NODE_TIMEOUT);
      try { return await recovery.check(hash, stop.signal); }
      catch (error) {
        if (stop.signal.aborted) throw stop.signal.reason;
        throw Error(depositNodeError(error));
      } finally { clearTimeout(timer); }
    },
    close: () => {
      stop.abort(); deps.signal.removeEventListener("abort", abort);
      return closing ??= transferDeadline(async () => { await connection?.disconnect(); }, DEPOSIT_NODE_CLOSE_TIMEOUT)
        .catch(() => { throw Error(T.nodeClose); });
    },
  };
}
