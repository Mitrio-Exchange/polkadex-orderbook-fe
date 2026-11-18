import { ApiPromise, WsProvider } from "@polkadot/api";
import { CHAIN_TYPES } from "./bareExtrinsic";

export type RecoveryNodeConnection = { ready: Promise<ApiPromise>; disconnect: () => Promise<void> };
export const RECOVERY_NODE_TIMEOUT = 15_000;

// Dedicated to one explicit status check; never enters the shared signing
// connection cache. No provider retries after this one-shot connection fails.
export function connectRecoveryNode(url: string): RecoveryNodeConnection {
  const provider = new WsProvider(url, false, {}, RECOVERY_NODE_TIMEOUT);
  const api = new ApiPromise({ provider, noInitWarn: true, throwOnConnect: true, types: CHAIN_TYPES });
  api.on("error", () => undefined); // Readiness and bounded readers surface failures.
  // Keep the connection closable even if connect() throws synchronously.
  const connecting = (async () => { await provider.connect(); })();
  return { ready: Promise.all([api.isReadyOrError, connecting]).then(([ready]) => ready), disconnect: () => api.disconnect() };
}
