import { ApiPromise, WsProvider } from "@polkadot/api";

export type RemovalNodeConnection = { ready: Promise<ApiPromise>; disconnect: () => Promise<void> };
export const REMOVAL_NODE_TIMEOUT = 15_000;

// Separate from the app's shared signing connection. Disable automatic reconnect
// so a failed or closed one-shot check cannot keep trying in the background.
export const connectRemovalNode = (url: string): RemovalNodeConnection => {
  const provider = new WsProvider(url, false, {}, REMOVAL_NODE_TIMEOUT);
  const api = new ApiPromise({ provider, noInitWarn: true, throwOnConnect: true });
  api.on("error", () => undefined); // The readiness promise and bounded reader report errors.
  return { ready: Promise.all([api.isReadyOrError, provider.connect()]).then(([ready]) => ready),
    disconnect: () => api.disconnect() };
};
