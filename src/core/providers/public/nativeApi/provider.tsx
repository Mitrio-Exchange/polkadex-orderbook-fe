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

/*
 * The chain the venue settles on (VENUE_RPC_URL), on the one connection the
 * venue service also reads and writes through (venue/chain.ts). The connection
 * banner, the fee quotes and the funds screens read it here.
 */
export const NativeApiProvider: T.NativeApiComponent = ({ children }) => {
  const [state, dispatch] = useReducer(nativeApiReducer, initialState);

  const [reloadRequired, setReloadRequired] = useState(false);

  useEffect(() => {
    let api: ApiPromise;
    try {
      api = venueService().connection();
    } catch (error) {
      // An unset or malformed VENUE_* setting: no chain to reach, and the banner says so.
      console.error("[api provider]", error);
      dispatch(A.nativeApiConnectError());
      return;
    }

    let generation = 0;
    const onError = (_error: unknown) => {
      generation++;
      console.error("[api provider] connection unavailable");
      dispatch(A.nativeApiConnectError());
    };
    let verifiedRuntime: string | undefined;
    const runtimeKey = () => {
      const { specName, specVersion, transactionVersion } = api.runtimeVersion;
      return `${specName}:${specVersion}:${transactionVersion}`;
    };
    // The API emits decorated after replacing its runtime metadata and extrinsics.
    // Startup also emits this event, before there is a verified session to invalidate.
    const onDecorated = () => {
      if (verifiedRuntime !== undefined && runtimeKey() !== verifiedRuntime) setReloadRequired(true);
    };
    const onReady = () => {
      try {
        if (!venueConfig.ok) throw new Error("Invalid venue configuration");
        assertChainIdentity(api, venueConfig.config);
        const current = runtimeKey();
        if (verifiedRuntime !== undefined && current !== verifiedRuntime) {
          setReloadRequired(true);
          return;
        }
        verifiedRuntime = current;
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
