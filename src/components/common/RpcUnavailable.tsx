import { useId } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { SHELL } from "@/copy/shell";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { legalRoutes } from "@/pages/legalRoutes";
import { EXIT_PATH, HELP_PATH } from "@/lib/routes/appPaths";

export function RpcUnavailable() {
  const title = useId();
  const instructions = useId();
  return <Routes>
    {legalRoutes()}
    <Route path="*" element={
      <main aria-labelledby={title} className="mx-auto flex max-w-md flex-col gap-4 p-6 [overflow-wrap:anywhere]">
        <div role="alert">
          <h1 id={title} className="text-xl font-semibold">{SHELL.noVerifiedChain}</h1>
        </div>
        <p id={instructions}>{SHELL.reconnectInfo}</p>
        <button type="button" aria-describedby={instructions} className="min-h-11 self-start underline"
          onClick={() => window.location.reload()}>
          {SHELL.checkNodes}
        </button>
        <Link to={EXIT_PATH} className="flex min-h-11 items-center underline">{EXIT_RECOVERY.title}</Link>
        <Link to={HELP_PATH} className="flex min-h-11 items-center underline">{SHELL.helpLink}</Link>
      </main>
    } />
  </Routes>;
}
