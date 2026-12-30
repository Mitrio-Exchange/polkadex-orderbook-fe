import { Link } from "react-router-dom";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { EXIT_PATH } from "@/lib/routes/appPaths";
import type { OrderReadinessView } from "@orderbook/core/hooks/useOrderReadiness";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";

export function OrderReadinessStatus({ readiness }: { readiness: OrderReadinessView }) {
  return <div className="rounded-lg border border-border p-3 text-xs flex flex-col gap-2">
    <span className="font-semibold">{T.title}</span>
    <p role="status" className={readiness.ready || readiness.checking || readiness.state === "loading"
      ? "text-muted" : "border-l-2 border-attention/45 pl-2 text-text"}>{T[readiness.state]}</p>
    {readiness.halted && <Link className="min-h-[44px] flex items-center text-text underline trade-focus" to={EXIT_PATH}>{EXIT_RECOVERY.title}</Link>}
    <button type="button" className="min-h-[44px] min-w-[44px] text-text self-start underline trade-focus disabled:opacity-50"
      disabled={readiness.checking || readiness.state === "loading"} onClick={readiness.refresh}>{T.retry}</button>
  </div>;
}
