import type { OrderReadinessView } from "@orderbook/core/hooks/useOrderReadiness";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";

export function OrderReadinessStatus({ readiness }: { readiness: OrderReadinessView }) {
  return <div className="rounded-lg border border-border p-3 text-xs flex flex-col gap-2">
    <span className="font-semibold">{T.title}</span>
    <p role="status" className={readiness.ready || readiness.checking ? "text-muted" : "text-accent-2"}>{T[readiness.state]}</p>
    <button type="button" className="min-h-[44px] min-w-[44px] text-accent-2 self-start hover:underline disabled:opacity-50"
      disabled={readiness.checking || readiness.state === "loading"} onClick={readiness.refresh}>{T.retry}</button>
  </div>;
}
