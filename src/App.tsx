import { Suspense, lazy } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { Trade } from "@/pages/Trade";
import { Home } from "@/pages/Home";
import { Markets } from "@/pages/Markets";
import { Deposit } from "@/pages/Deposit";
import { Transfer } from "@/pages/Transfer";
/*
  THE WALLET STACK IS A FEATURE OF THESE PAGES, NOT APPLICATION INFRASTRUCTURE.

  MM already mounts `BridgeWalletProvider` inside Bridge rather than at the root,
  which is the decision half of UX learnings 7.3a. This is the mechanism half,
  and without it the decision buys nothing: a static import lands in the shared
  bundle whether or not the component ever renders, so /trading was downloading
  and parsing wagmi, @web3modal, the Coinbase SDK and the WalletConnect core on
  every visit while using none of them.

  `lazy` plus a dynamic import puts them in their own chunk, fetched only when
  someone navigates to a route that needs them. The Next equivalent in the
  handover is `next/dynamic` with `ssr: false`; this is the Vite one.

  The /swap buy entry is also loaded on demand. It lists real markets and
  opens the existing Simple form; it does not load a swap or bridge SDK.
*/
const NetworkRecord = lazy(() => import("@/pages/NetworkRecord").then(m => ({ default: m.NetworkRecord })));
const Bridge = lazy(() =>
  import("@/pages/Bridge").then((m) => ({ default: m.Bridge }))
);
const Swap = lazy(() => import("@/pages/Swap").then((m) => ({ default: m.Swap })));
import { Wallet } from "@/pages/Wallet";
import { TradingAccounts } from "@/pages/TradingAccounts";
import { History } from "@/pages/History";
import { Faucet } from "@/pages/Faucet";
import { Maintenance } from "@/components/layout/Maintenance";
import { maintenanceState, reachableDuringMaintenance } from "@/lib/maintenance";
import { legalRoutes } from "@/pages/legalRoutes";
import { transferRecordRoute } from "@/lib/routes/transferRecord";
import { LEGACY_ROUTES, WALLET } from "@/lib/routes/wallet";
import { defaultConfig } from "@orderbook/core/config";

/**
 * Redirect an old path, keeping its query string.
 *
 * `<Navigate to={to}>` alone would drop `?asset=USDT`, silently discarding a
 * pre-selection and landing the user on a blank form. That is a loss nobody
 * reports, because it looks like the app simply asking again.
 */
function LegacyRedirect({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

export function App() {
  /*
    MAINTENANCE IS CHECKED BEFORE ANY ROUTE MOUNTS.

    Read once, at render, from the same runtime config the data layer uses. Two
    env keys for this already existed in the allowlist and NOTHING READ THEM, so
    setting MAINTENACE_MODE=true on the server did nothing at all - which is the
    worst possible state for a switch whose entire purpose is to be reached for
    in a hurry. See lib/maintenance.ts, including why both spellings are taken.

    Returning early rather than rendering a banner is the point: every route
    below this line talks to the engine or moves money.

    `useLocation`, not `window.location.pathname`. App does not otherwise
    consume router context, so with the global it would read the path ONCE and
    not re-evaluate on a client-side navigation: a user on an always-reachable
    route could click through to a closed one and find it rendering. That was
    latent when this was written and is LIVE now that the legal pages exist -
    they render inside AppShell, so its nav is right there to click.

    Which is also why clicking it behaves: the navigation re-renders App, the
    new path is not in the allowlist, and the notice appears. A nav that leads
    to a clear explanation is fine; one that leads to a half-loaded trading
    screen is not.
  */
  const { pathname } = useLocation();
  const maintenance = maintenanceState(__MM_RUNTIME_CONFIG__);
  if (maintenance.down && !reachableDuringMaintenance(pathname)) {
    return <Maintenance message={maintenance.message} />;
  }

  return (
    /*
      One boundary around the routes, not one per lazy route. A lazy route with
      no Suspense above it throws, and putting a boundary at each call site is
      four chances to forget - the fallback is the same in every case anyway.

      The fallback is deliberately empty rather than a spinner: these chunks are
      small and local, and a spinner that flashes for 80ms reads as jank rather
      than as progress. The screens have their own loading states once mounted.
    */
    <Suspense fallback={null}>
    <Routes>
      <Route element={<AppShell />}>
        {/*
          No marketing landing page (AD-15). The pitch lives on the business
          site; inside the app, "/" is the product. A landing page here would
          add a click between arriving and trading - and that is the click where
          you lose someone who was already sold.
        */}
        <Route path="/" element={<Home />} />
        <Route path="/trading/:id" element={<Trade />} />
        {/* The landing market comes from config, not from a literal here.
            It was hardcoded in THREE places with THREE different values -
            "DOTUSDT" in the subscription fallback and envKeys, "PDEXUSDT" here
            and in nav.ts, "WETHUSDT" in .env.example. defaultConfig.landingPageMarket
            reads LANDING_PAGE and is what getMarketUrl already uses, so links
            and routing now agree by construction rather than by coincidence. */}
        <Route
          path="/trading"
          element={<Navigate to={`/trading/${defaultConfig.landingPageMarket}`} replace />}
        />
        <Route path="/markets" element={<Markets />} />
        {/*
          Everything that moves money lives under /wallet. Routes are the
          information architecture: each action is a URL you can bookmark, send
          to support, reload without losing state, and leave with the back
          button. See docs/FUNDS-UX-PROPOSAL.md section 2.
        */}
        <Route path={WALLET.root} element={<Wallet />} />
        <Route path={WALLET.deposit} element={<Deposit />} />
        <Route path={WALLET.withdraw} element={<Transfer />} />
        <Route path={WALLET.transfer} element={<Transfer />} />
        <Route path={WALLET.bridge} element={<Bridge />} />
        <Route path={WALLET.activity} element={<History />} />
        <Route path={transferRecordRoute} element={<NetworkRecord />} />
        <Route path={WALLET.accounts} element={<TradingAccounts />} />
        <Route path="/swap" element={<Swap />} />

        {/*
          Links to the old paths were shared during the testnet programme, so
          every one of them redirects rather than 404s - a broken link is worse
          than a missing one (UX learnings 5.2). The map and its query-string
          handling are tested in src/lib/routes/wallet.test.ts.
        */}
        {Object.entries(LEGACY_ROUTES).map(([from, to]) => (
          <Route key={from} path={from} element={<LegacyRedirect to={to} />} />
        ))}
        {/*
          No /rewards. It was a stub from the OFE days with no rewards behind it
          (review 2026-11-18, story A1); the catch-all below sends an old link
          to /markets.
        */}
        {/*
          Registered unconditionally, even on a build with no faucet. The link
          gets shared in testing chats, and a 404 on a URL someone was told to
          use is worse than a page that explains itself (learnings 5.2). The
          page decides what to render; the NAV entry is what disappears.
        */}
        <Route path="/faucet" element={<Faucet />} />
        {/*
          Legal pages stay reachable during maintenance, which is why their
          paths come from routes/legal.ts rather than being written twice - see
          lib/maintenance.ts.
        */}
        {legalRoutes()}
        <Route path="*" element={<Navigate to="/markets" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
