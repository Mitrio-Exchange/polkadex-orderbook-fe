import { recoveryNodeUrl } from "@/lib/network/recoveryNodeUrl";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
export function depositNodeUrl(input: string): string {
  try { return recoveryNodeUrl(input); }
  catch { throw Error(T.nodeUrl); }
}
// Raw provider failures can carry keyed paths or queries. Show only owned copy.
export function depositNodeError(error: unknown): string {
  const publicMessages: readonly string[] = [T.nodeUrl, T.nodeTimeout, T.nodeFailed, T.readNetwork,
    T.readFailed, T.blocked, T.noLocks, T.otherTab, T.storageAfter];
  return error instanceof Error && publicMessages.includes(error.message) ? error.message : T.nodeFailed;
}
