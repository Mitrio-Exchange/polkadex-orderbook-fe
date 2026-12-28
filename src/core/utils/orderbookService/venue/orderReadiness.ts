import type { VenueRest } from "@/venue/rest";
import { VenueError } from "@/venue/errors";
import { ORDER_READINESS as T } from "@/copy/orderReadiness";
import { SEND_TO_WALLET as S } from "@/copy/sendToWallet";
import { ORDER_READINESS_TIMEOUT_MS, orderReadinessFresh, orderReadinessState, type OrderReadiness } from "@/lib/trade/orderReadiness";

const unavailable = () => new VenueError({ kind: "invalid", reason: "order_preflight_unavailable", message: T.notSent });

// Only a public read happens here. These errors establish that this preflight
// sent no order, unlike transport failures after POST /orders begins.
export const readOrderReadiness = async (rest: VenueRest, signal?: AbortSignal,
  halted?: () => Promise<boolean | null>): Promise<OrderReadiness> => {
  signal?.throwIfAborted();
  const stop = new AbortController();
  const abort = () => stop.abort(signal?.reason);
  const checkedAt = Date.now();
  // A halt is on the network. The exchange's health check has no field for it, so this one wins.
  const stopped = signal?.aborted ? null : halted?.().catch(() => null) ?? null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(unavailable()), ORDER_READINESS_TIMEOUT_MS);
    });
    // A known halt does not wait for an exchange that no longer answers.
    const known = Promise.resolve(stopped).then(value => value === true ? "halted" as const : new Promise<never>(() => undefined));
    const health = await Promise.race([rest.health(stop.signal), cancelled, known]);
    stop.signal.throwIfAborted();
    if (health === "halted") { stop.abort(); return { state: health, checkedAt }; }
    return { state: await stopped === true ? "halted" : orderReadinessState(health), checkedAt };
  } catch {
    signal?.throwIfAborted();
    if (await stopped === true) return { state: "halted", checkedAt };
    throw unavailable();
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
};

export const assertOrderEntry = (readiness: OrderReadiness): void => {
  if (!orderReadinessFresh(readiness)) throw unavailable();
  if (readiness.state !== "open") throw new VenueError({ kind: "invalid",
    reason: `order_preflight_${readiness.state}`, message: readiness.state === "halted" ? T.notSentHalted
      : readiness.state === "stopped" ? T.notSentStopped : T.notSentPaused });
};

/**
 * Said before the wallet is asked to sign. /healthz has one flag for both: every cause that sets
 * `order_entry_open` to false closes new sends too (venue api.md §13 and §14: the liveness floor, a
 * stale chain, a short disk, the entry budget and a revoked snapshot; frontend guide 4.9). The two
 * have separate refusal names only because they are separate requests.
 * A check that cannot be read is not a closure, so it does not hold the send.
 */
export const assertSendsOpen = async (rest: VenueRest): Promise<void> => {
  const readiness = await readOrderReadiness(rest).catch(() => null);
  if (!readiness || readiness.state === "open") return;
  throw new VenueError({ kind: "invalid", reason: "withdrawal_preflight_closed",
    message: readiness.state === "stopped" ? S.stoppedBefore : S.closedBefore });
};
