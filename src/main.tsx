import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { setRuntimeConfig } from "@orderbook/core/config";

import { BRAND } from "./config/brand";
import { initSentry } from "./lib/sentry";
import "./i18n";
import "./index.css";
import { Providers } from "./providers/Providers";
import { App } from "./App";

// The off-chain engine is reached through the Apollo client in
// src/core/config/graphql.ts, configured from GRAPHQL_URL. There is no boot-time
// transport setup to do here.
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
setRuntimeConfig(
  Object.fromEntries(
    Object.entries(import.meta.env as Record<string, string | undefined>)
      .filter(([k]) => k.startsWith("VITE_"))
      .map(([k, v]) => [k.slice("VITE_".length), v])
  )
);

// No-ops without a DSN, and loads the SDK only when there is one.
initSentry();

// The name is provisional (codename MM), so it is applied at runtime from a
// single source rather than being frozen into index.html.
document.title = BRAND.titleTemplate();
document
  .querySelector('meta[name="description"]')
  ?.setAttribute("content", BRAND.tagline);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Providers>
        <App />
      </Providers>
    </BrowserRouter>
  </React.StrictMode>
);
