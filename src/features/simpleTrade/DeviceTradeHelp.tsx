import { Link } from "react-router-dom";
import { DEVICE_TRADE as T } from "@/copy/deviceTrade";
import type { DeviceProblem } from "@/lib/trade/deviceProblem";
import { WALLET } from "@/lib/routes/wallet";
import { Button } from "@/ui";

const helpLink = "flex min-h-[44px] min-w-[44px] items-center justify-center text-accent-2 underline";

/** Navigation and explicit reads only. Never sets up, expands or replaces a key. */
export function DeviceTradeHelp({ issue, fromNode = false, showMessage = true, onCheckFunds }: {
  issue: DeviceProblem | null | undefined; fromNode?: boolean; showMessage?: boolean; onCheckFunds?: () => void;
}) {
  if (!issue) return null;
  return <div role={showMessage ? "alert" : undefined} className="flex flex-col gap-2 text-sm [overflow-wrap:anywhere]">
    {showMessage && <p>{T.reason[issue]}</p>}
    {issue === "missingKey" && <p className="text-muted">{T.origin}</p>}
    {issue === "window" && <p className="text-muted">{T.window}</p>}
    {fromNode && issue !== "locked" && <p className="text-xs text-muted">{T.node}</p>}
    {onCheckFunds && ["locked", "access"].includes(issue) && <Button full variant="secondary" onClick={onCheckFunds}>{T.checkFunds}</Button>}
    {issue !== "connect" && <>
      <Link className={helpLink} to={WALLET.accounts}>{T.manage}</Link>
      {issue === "pair" && <Link className={helpLink} to="/markets">{T.markets}</Link>}
      <p className="text-xs text-muted">{T.draft}</p>
    </>}
  </div>;
}
