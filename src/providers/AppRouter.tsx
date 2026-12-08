import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Route, Routes } from "react-router-dom";
import { isIpfsMode, isSharedGatewayPath } from "@/config/hosting";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { DEMO_PATH, EXIT_PATH, HELP_PATH } from "@/lib/routes/appPaths";
import { Help } from "@/pages/Help";
import { Demo } from "@/pages/Demo";
import { HOSTING as T } from "@/copy/hosting";

const ExitRecovery = lazy(() => import("@/pages/ExitRecovery").then(m => ({ default: m.ExitRecovery })));

export function AppRouter({ children, mode = import.meta.env.MODE }: { children: ReactNode; mode?: string }) {
  const Router = isIpfsMode(mode) ? HashRouter : BrowserRouter;
  return <Router><Routes>
    <Route path={HELP_PATH} element={<Help ipfs={isIpfsMode(mode)} />} />
    <Route path={DEMO_PATH} element={<Demo />} />
    <Route path={EXIT_PATH} element={<Suspense fallback={<p role="status">{EXIT_RECOVERY.checking}</p>}><ExitRecovery /></Suspense>} />
    <Route path="*" element={children} />
  </Routes></Router>;
}

// Outside Providers, so blocked pages never open the key store or ask a wallet.
export function HostingBoundary({ children, mode = import.meta.env.MODE, pathname = window.location.pathname }:
  { children: ReactNode; mode?: string; pathname?: string }) {
  if (!isIpfsMode(mode) || !isSharedGatewayPath(pathname)) return <>{children}</>;
  return <main className="min-h-screen grid place-items-center bg-bg text-text p-6">
    <section className="max-w-lg flex flex-col gap-4" role="alert">
      <h1 className="text-xl font-semibold">{T.title}</h1>
      <p>{T.reason}</p><p>{T.blocked}</p><p>{T.remedy}</p>
      <p className="text-muted">{T.continuity}</p>
    </section>
  </main>;
}
