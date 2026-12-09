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
      const api = await Promise.race([node.ready, deadline]);
      assertChainIdentity(api, identity);
      const [health, head] = await Promise.race([
        Promise.all([api.rpc.system.health(), api.rpc.chain.getFinalizedHead()]), deadline,
      ]);
      if (health.isSyncing.isTrue || !/^0x[0-9a-f]{64}$/i.test(head.toHex()) || /^0x0+$/.test(head.toHex())) continue;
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
