import { useEffect, useReducer, useState } from "react";
import { ApiPromise } from "@polkadot/api";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";

import { SHELL } from "@/copy/shell";
import { venueConfig } from "@/config/venue";
import { assertChainIdentity } from "@orderbook/core/utils/orderbookService/venue/chain";
import { Provider } from "./context";
import { nativeApiReducer, initialState } from "./reducer";
import * as T from "./types";
import * as A from "./actions";

// Returning from Help can remount this provider with the same cached API.
// Keep its first verified metadata identity until the document is reloaded.
const runtimeSessions = new WeakMap<ApiPromise, { version?: string; changed: boolean }>();

/*
 * The chain the venue settles on (VENUE_RPC_URL), on the one connection the
 * venue service also reads and writes through (venue/chain.ts). The connection
 * banner, the fee quotes and the funds screens read it here.
 */
export const NativeApiProvider: T.NativeApiComponent = ({ children }) => {
  const [state, dispatch] = useReducer(nativeApiReducer, initialState);

  const [reloadRequired, setReloadRequired] = useState<boolean | null>(null);

  useEffect(() => {
    let api: ApiPromise;
    try {
      api = venueService().connection();
    } catch (error) {
      // An unset or malformed VENUE_* setting: no chain to reach, and the banner says so.
      console.error("[api provider]", error);
      setReloadRequired(false);
      dispatch(A.nativeApiConnectError());
      return;
    }

    const session = runtimeSessions.get(api) ?? { changed: false };
    runtimeSessions.set(api, session);
    if (session.changed) {
      setReloadRequired(true);
      return;
    }

    let generation = 0;
    const onError = (_error: unknown) => {
      generation++;
      console.error("[api provider] connection unavailable");
      dispatch(A.nativeApiConnectError());
    };
    const runtimeKey = () => {
      const { specName, specVersion, transactionVersion } = api.runtimeVersion;
      return `${specName}:${specVersion}:${transactionVersion}`;
    };
    // The API emits decorated after replacing its runtime metadata and extrinsics.
    // Startup also emits this event, before there is a verified session to invalidate.
    const hasChanged = () => {
      if (session.version !== undefined && runtimeKey() !== session.version) {
        session.changed = true;
        setReloadRequired(true);
      }
      return session.changed;
    };
    const onDecorated = () => { hasChanged(); };
    const onReady = () => {
      try {
        if (!venueConfig.ok) throw new Error("Invalid venue configuration");
        assertChainIdentity(api, venueConfig.config);
        if (hasChanged()) return;
        session.version ??= runtimeKey();
        dispatch(A.nativeApiConnectData(api));
      } catch (error) { onError(error); }
    };
    // `ready` comes once; after a reconnect only `connected` does. The connection may also be
    // ready before this provider mounts, when the service read first.
    const onConnected = () => {
      const attempt = ++generation;
      void api.isReady.then(() => { if (attempt === generation) onReady(); },
        error => { if (attempt === generation) onError(error); });
    };
    const onDisconnected = () => {
      generation++;
      dispatch(A.nativeApiConnectError());
    };

    /*
     * The bootstrap failure that never reaches us as a rejected promise.
     *
     * @polkadot/api builds "FATAL: Unable to initialize the API" in Init.js and
     * emits 'error', which `onError` handles. Something on that path also
     * leaves a rejected promise nobody owns; a window-level listener is the only
     * handle on it. Deliberately not preventDefault: a dead endpoint should keep
     * reaching error reporting. Matched on message text, narrowly.
     */
    const RPC_BOOTSTRAP_FAILURE =
      /Unable to initialize the API|No response received from RPC endpoint/i;
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { message?: string } | string | undefined;
      const message =
        typeof reason === "string" ? reason : (reason?.message ?? "");
      if (RPC_BOOTSTRAP_FAILURE.test(message)) onError(message);
    };

    // If the route was closed during an upgrade, check the cached API before
    // allowing any of its trading children to mount again.
    if (api.isConnected && hasChanged()) return;
    setReloadRequired(false);
    api.on("decorated", onDecorated);
    api.on("ready", onReady);
    api.on("connected", onConnected);
    api.on("disconnected", onDisconnected);
    api.on("error", onError);
    if (typeof window !== "undefined") {
      window.addEventListener("unhandledrejection", onUnhandledRejection);
    }
    if (api.isConnected) onConnected();

    return () => {
      generation++;
      api.off("decorated", onDecorated);
      api.off("ready", onReady);
      api.off("connected", onConnected);
      api.off("disconnected", onDisconnected);
      api.off("error", onError);
      if (typeof window !== "undefined") {
        window.removeEventListener("unhandledrejection", onUnhandledRejection);
      }
    };
  }, []);

  if (reloadRequired === null) return null;
  if (reloadRequired) return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 role="alert" className="text-xl font-semibold">{SHELL.runtimeChanged}</h1>
      <p>{SHELL.runtimeReview}</p>
      <button type="button" className="min-h-11 self-start underline" onClick={() => window.location.reload()}>
        {SHELL.reloadPage}
      </button>
    </main>
  );
  return <Provider value={state}>{children}</Provider>;
};
