import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { Trade } from "@/pages/Trade";
import { Markets } from "@/pages/Markets";
import { Deposit } from "@/pages/Deposit";
import { Transfer } from "@/pages/Transfer";
import { Bridge } from "@/pages/Bridge";
import { Swap } from "@/pages/Swap";
import { Wallet } from "@/pages/Wallet";
import { TradingAccounts } from "@/pages/TradingAccounts";
import { History } from "@/pages/History";
import { Rewards } from "@/pages/Rewards";
import { LEGACY_ROUTES, WALLET } from "@/lib/routes/wallet";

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
  return (
    <Routes>
      <Route element={<AppShell />}>
        {/*
          No marketing landing page (AD-15). The pitch lives on the business
          site; inside the app, "/" is the product. A landing page here would
          add a click between arriving and trading - and that is the click where
          you lose someone who was already sold.
        */}
        <Route path="/" element={<Navigate to="/markets" replace />} />
        <Route path="/trading/:id" element={<Trade />} />
        <Route path="/trading" element={<Navigate to="/trading/PDEXUSDT" replace />} />
        <Route path="/markets" element={<Markets />} />
        {/*
          Everything that moves money lives under /wallet. Routes are the
          information architecture: each action is a URL you can bookmark, send
          to support, reload without losing state, and leave with the back
          button. See docs/FUNDS-UX-PROPOSAL.md section 2.
        */}
        <Route path={WALLET.root} element={<Wallet />} />
        <Route path={WALLET.deposit} element={<Deposit />} />
        <Route path={WALLET.withdraw} element={<Deposit />} />
        <Route path={WALLET.transfer} element={<Transfer />} />
        <Route path={WALLET.bridge} element={<Bridge />} />
        <Route path={WALLET.activity} element={<History />} />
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
        <Route path="/rewards" element={<Rewards />} />
        <Route path="*" element={<Navigate to="/markets" replace />} />
      </Route>
    </Routes>
  );
}
