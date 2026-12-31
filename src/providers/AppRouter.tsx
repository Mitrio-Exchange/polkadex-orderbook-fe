import { lazy, Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Link, Outlet, Route, Routes, matchRoutes, useLocation } from "react-router-dom";
import { isIpfsMode, isSharedGatewayPath } from "@/config/hosting";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { DEMO_PATH, EXIT_PATH, HELP_PATH } from "@/lib/routes/appPaths";
import { LEGAL, LEGAL_ROUTES } from "@/lib/routes/legal";
import { LEGAL_COPY } from "@/copy/legal";
import { LEGAL_DOCS } from "@/config/legal";
import { legalRoutes } from "@/pages/legalRoutes";
import { Help } from "@/pages/Help";
import { Demo } from "@/pages/Demo";
import { HOSTING as T } from "@/copy/hosting";

const ExitRecovery = lazy(() => import("@/pages/ExitRecovery").then(m => ({ default: m.ExitRecovery })));

// Confirmation lives in memory for this loaded page. No location or identity is collected here.
type Answer = "pending" | "confirmed" | "declined";

function MainnetAccess({ answer, onAnswer }: { answer: Answer; onAnswer: (answer: Answer) => void }) {
  return <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-8 text-text">
    <h1 className="text-2xl font-bold">{LEGAL_COPY.accessTitle}</h1>
    <ul className="list-disc space-y-2 pl-5">{LEGAL_COPY.accessRules.map(rule => <li key={rule}>{rule}</li>)}</ul>
    <Link className="underline" to={LEGAL.terms}>{LEGAL_DOCS.terms.title}</Link>
    {answer === "declined"
      ? <p role="alert">{LEGAL_COPY.declined}</p>
      : <div className="flex flex-wrap gap-3">
        <button className="min-h-11 rounded bg-accent px-4 text-white" onClick={() => onAnswer("confirmed")}>{LEGAL_COPY.confirm}</button>
        <button className="min-h-11 rounded border border-border px-4" onClick={() => onAnswer("declined")}>{LEGAL_COPY.decline}</button>
      </div>}
  </main>;
}

const standalonePaths = [HELP_PATH, EXIT_PATH, DEMO_PATH].map(path => ({ path }));
const withLegal = [...standalonePaths, ...LEGAL_ROUTES.map(path => ({ path }))];

// These routes can load without SettingsPanel. Apply only the display preference
// before painting, including the lazy loading and mainnet eligibility states.
function StandaloneTheme({ standaloneLegal }: { standaloneLegal: boolean }) {
  const { pathname } = useLocation();
  const standalone = matchRoutes(standaloneLegal ? withLegal : standalonePaths, { pathname }) !== null;
  useLayoutEffect(() => {
    if (!standalone) return;
    let theme = "dark";
    try {
      if (localStorage.getItem("nova-theme") === "light") theme = "light";
    } catch {
      // Storage may be blocked even when the page itself is available.
    }
    document.documentElement.dataset.theme = theme;
  }, [standalone, pathname]);
  return null;
}

export function AppRouter({ children, mode = import.meta.env.MODE }: { children: ReactNode; mode?: string }) {
  const [answer, setAnswer] = useState<Answer>("pending");
  const Router = isIpfsMode(mode) ? HashRouter : BrowserRouter;
  const mainnet = import.meta.env.VITE_NETWORK === "mainnet";
  const standaloneLegal = mainnet || isIpfsMode(mode);
  const access = mainnet && answer !== "confirmed"
    ? <MainnetAccess answer={answer} onAnswer={setAnswer} />
    : <Outlet />;
  return <Router><StandaloneTheme standaloneLegal={standaloneLegal} /><Suspense fallback={<p role="status">{LEGAL_COPY.loading}</p>}><Routes>
    <Route path={HELP_PATH} element={<Help ipfs={isIpfsMode(mode)} />} />
    <Route path={DEMO_PATH} element={<Demo />} />
    {standaloneLegal && legalRoutes()}
    <Route element={access}>
      <Route path={EXIT_PATH} element={<Suspense fallback={<p role="status">{EXIT_RECOVERY.checking}</p>}><ExitRecovery /></Suspense>} />
      <Route path="*" element={children} />
    </Route>
  </Routes></Suspense></Router>;
}

// Outside Providers, so blocked pages never open the key store or ask a wallet.
export function HostingBoundary({ children, mode = import.meta.env.MODE, pathname = window.location.pathname }:
  { children: ReactNode; mode?: string; pathname?: string }) {
  // This device's key trades with no wallet prompt, so a page that frames this one could steer a
  // click into a trade. nginx refuses frames with a header; a static gateway has no way to.
  if (window.parent !== window) return <main className="min-h-screen grid place-items-center bg-bg text-text p-6">
    <section className="max-w-lg flex flex-col gap-4" role="alert">
      <h1 className="text-xl font-semibold">{T.framedTitle}</h1>
      <p>{T.framedReason}</p>
      <a className="min-h-[44px] inline-flex items-center underline" href={window.location.href} target="_blank" rel="noopener noreferrer">{T.framedOpen}</a>
    </section>
  </main>;
  if (!isIpfsMode(mode) || !isSharedGatewayPath(pathname)) return <>{children}</>;
  return <main className="min-h-screen grid place-items-center bg-bg text-text p-6">
    <section className="max-w-lg flex flex-col gap-4" role="alert">
      <h1 className="text-xl font-semibold">{T.title}</h1>
      <p>{T.reason}</p><p>{T.blocked}</p><p>{T.remedy}</p>
      <p className="text-muted">{T.continuity}</p>
    </section>
  </main>;
}
