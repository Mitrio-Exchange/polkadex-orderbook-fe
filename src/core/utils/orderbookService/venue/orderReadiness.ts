import type { VenueRest } from "@/venue/rest";
import { VenueError } from "@/venue/errors";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";
import { ORDER_READINESS_TIMEOUT_MS, orderReadinessFresh, orderReadinessState, type OrderReadiness } from "@/lib/trade/orderReadiness";

const unavailable = () => new VenueError({ kind: "invalid", reason: "order_preflight_unavailable", message: T.notSent });

// Only a public read happens here. These errors establish that this preflight
// sent no order, unlike transport failures after POST /orders begins.
export const readOrderReadiness = async (rest: VenueRest, signal?: AbortSignal): Promise<OrderReadiness> => {
  signal?.throwIfAborted();
  const stop = new AbortController();
  const abort = () => stop.abort(signal?.reason);
  const checkedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(unavailable()), ORDER_READINESS_TIMEOUT_MS);
    });
    const health = await Promise.race([rest.health(stop.signal), cancelled]);
    stop.signal.throwIfAborted();
    return { state: orderReadinessState(health), checkedAt };
  } catch {
    signal?.throwIfAborted();
    throw unavailable();
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
};

export const assertOrderEntry = (readiness: OrderReadiness): void => {
  if (!orderReadinessFresh(readiness)) throw unavailable();
  if (readiness.state !== "open") throw new VenueError({ kind: "invalid",
    reason: `order_preflight_${readiness.state}`, message: readiness.state === "stopped" ? T.notSentStopped : T.notSentPaused });
};
