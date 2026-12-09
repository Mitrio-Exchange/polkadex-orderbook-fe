import { Link, Route, Routes } from "react-router-dom";
import { SHELL } from "@/copy/shell";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { legalRoutes } from "@/pages/legalRoutes";
import { EXIT_PATH, HELP_PATH } from "@/lib/routes/appPaths";

export function RpcUnavailable() {
  return <Routes>
    {legalRoutes()}
    <Route path="*" element={<main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 role="alert" className="text-xl font-semibold">{SHELL.noVerifiedChain}</h1>
      <p>{SHELL.reconnectInfo}</p>
      <button className="min-h-11 self-start underline" onClick={() => window.location.reload()}>{SHELL.checkNodes}</button>
      <Link to={EXIT_PATH} className="underline">{EXIT_RECOVERY.title}</Link>
      <Link to={HELP_PATH} className="underline">{SHELL.helpLink}</Link>
    </main>} />
  </Routes>;
}
