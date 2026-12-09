import React from "react";
import ReactDOM from "react-dom/client";
import { AppRouter, HostingBoundary } from "./providers/AppRouter";

import { setRuntimeConfig } from "@orderbook/core/config";

import { findEmptyRequired } from "./config/envKeys";

import { SHELL } from "./copy/shell";
import { BRAND } from "./config/brand";
import { maintenanceState } from "./lib/maintenance";
import { initSentry } from "./lib/sentry";
import "./index.css";

// A direct practice visit must not initialise wallets, subscriptions or the venue.
const LiveExchange = React.lazy(async () => {
  initSentry();
  if (import.meta.env.VITE_VENUE_FALLBACK_RPC_URL && !maintenanceState(__MM_RUNTIME_CONFIG__).down) {
    const { prepareVenueRpc } = await import("@orderbook/core/utils/orderbookService/venue/service");
    if (!await prepareVenueRpc()) {
      const { RpcUnavailable } = await import("./components/common/RpcUnavailable");
      return { default: RpcUnavailable };
    }
  }
  const [{ Providers }, { App }] = await Promise.all([import("./providers/Providers"), import("./App")]);
  return { default: () => <Providers><App /></Providers> };
});

// The venue is reached through its gateway and the chain it settles on, both
// configured from the VENUE_* settings (src/config/venue.ts). There is no
// boot-time transport setup to do here.
//
// This file used to call Amplify.configure(awsconfig) inside a swallowing
// try/catch - a survival from the retired AWS AppSync backend. The vendored
// core has been Amplify-free since the Rust server replaced it, so the call
// configured a transport nothing used, on every page load, behind a catch that
// would have hidden it failing. Removed with the AppSync orphans the core sync
// had also been leaving behind (see docs/DECISIONS.md AD-8).

// Fill the data layer's config store BEFORE anything renders.
//
// Core used to read process.env directly, substituted at build time by Vite.
// It now reads this store, which means a configuration change takes effect on
// restart rather than requiring a rebuild - and adding a key no longer means
// remembering to add a matching `define`.
//
// Order matters: this must run before any component mounts and asks core for a
// value. It is at module scope in the entry file for exactly that reason.
setRuntimeConfig(__MM_RUNTIME_CONFIG__);

// FAIL LOUDLY ON AN EMPTY CONFIG.
//
// Without this the app boots, renders its entire shell, and shows no data -
// which reads as a backend outage and sends you looking in the wrong place. It
// is the same defect class as rendering a failed read as an empty list: silence
// where there should be a complaint.
//
// Not a thrown error: a blank page helps nobody debug. A console error names
// the exact keys, and Sentry picks it up in a deployed environment.
{
  const missing = findEmptyRequired(__MM_RUNTIME_CONFIG__);
  if (missing.length) {
    console.error(
      `[config] Required configuration is empty: ${missing.join(", ")}.\n` +
        "The app will render but cannot load data. Check .env and restart the " +
        "dev server - values are injected at build time, so a running server " +
        "does not pick up an edit."
    );
  }
}

// The name is provisional (codename MM), so it is applied at runtime from a
// single source rather than being frozen into index.html.
/*
  Redundant for the first paint - scripts/viteBrandHtml.ts now injects the title
  and description into index.html at build time, because crawlers do not run
  JavaScript and a runtime title is invisible to every link preview.

  Kept for client-side navigation, which is the case build-time injection cannot
  cover and users hit constantly.
*/
document.title = BRAND.titleTemplate();
document
  .querySelector('meta[name="description"]')
  ?.setAttribute("content", BRAND.tagline);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HostingBoundary>
      <AppRouter>
        <React.Suspense fallback={<p role="status" className="p-4 text-muted">{SHELL.openingExchange}</p>}><LiveExchange /></React.Suspense>
      </AppRouter>
    </HostingBoundary>
  </React.StrictMode>
);
