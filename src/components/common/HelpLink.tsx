import { Link, useLocation } from "react-router-dom";
import { HELP, type HELP_TOPICS } from "@/copy/help";
import { EXIT_PATH, HELP_PATH } from "@/lib/routes/appPaths";
import { resolveLegacyRoute, WALLET } from "@/lib/routes/wallet";
import { parseDirection } from "@/lib/wallet/transfer";

type Topic = keyof typeof HELP_TOPICS;
const topics = new Map<string, Topic>([
  [WALLET.root, "funds"], [WALLET.deposit, "add"], [WALLET.withdraw, "send"],
  [WALLET.bridge, "bridge"], [WALLET.activity, "waits"], [WALLET.accounts, "permissions"],
  [EXIT_PATH, "recovery"], ["/swap", "limits"],
]);

export function HelpLink({ topic }: { topic?: Topic }) {
  const { pathname, search } = useLocation();
  const path = resolveLegacyRoute(pathname) ?? pathname.replace(/\/$/, "");
  let current = topic ?? topics.get(path);
  if (path === WALLET.transfer) {
    const direction = parseDirection(new URLSearchParams(search).get("direction"));
    current = direction === "to-funding" ? "send" : "add";
  } else if (path.startsWith("/trading/")) {
    current = "limits";
  }
  return <Link to={current ? `${HELP_PATH}?topic=${current}` : HELP_PATH}
    target="_blank" rel="noopener noreferrer" className="text-sm text-accent-2 underline">
    {HELP.entry}
  </Link>;
}
