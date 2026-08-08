import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Amplify } from "aws-amplify";

import { BRAND } from "./config/brand";
import "./i18n";
import "./index.css";
import awsconfig from "./aws-exports";
import { Providers } from "./providers/Providers";
import { App } from "./App";

// Configure the off-chain orderbook engine client.
try {
  Amplify.configure(awsconfig);
} catch (e) {
  // eslint-disable-next-line no-console
  console.warn("Amplify configure skipped:", e);
}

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
