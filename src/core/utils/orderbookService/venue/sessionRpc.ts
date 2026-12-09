// A fresh session can change RPCs before any wallet, request journal or signer mounts.
// Both probes are read-only. An in-flight write is never sent through this path.
import { assertChainIdentity } from "./chain";
import { connectRecoveryNode } from "./recoveryNodeConnection";

export async function selectSessionRpc(
  primary: string, secondary: string, identity: Parameters<typeof assertChainIdentity>[1],
  connect = connectRecoveryNode,
): Promise<string | null> {
  for (const url of new Set([primary, secondary])) {
    let node: ReturnType<typeof connect> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      node = connect(url);
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("RPC probe timed out")), 5_000);
      });
      assertChainIdentity(await Promise.race([node.ready, deadline]), identity);
      return url;
    } catch {
      // Never expose the provider's URL or error payload to diagnostics.
    } finally {
      clearTimeout(timer);
      void node?.disconnect().catch(() => undefined);
    }
  }
  return null;
}
