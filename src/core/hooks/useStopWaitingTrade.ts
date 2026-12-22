import { useEffect, useRef, useState } from "react";
import { CANCEL_RECOVERY as R } from "@/copy/cancelRecovery";
import { STOP_TRADE as T } from "@/copy/stopTrade";
import { DEVICE_TRADE } from "@/copy/deviceTrade";
import { VenueError, definiteOrderFailure } from "@/venue/errors";
import { confirmedStop, STOP_TRADE_TIMEOUT_MS, type StopTradeResult } from "@/lib/trade/stopTrade";
import { venueService } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

type Result = { at: "result"; result: StopTradeResult; seq?: number; storageMessage?: string; refusalMessage?: string };
type Stage = { at: "review" } | { at: "sending" } | Result;

function localBlock(error: VenueError) {
  if (error.status !== null || error.kind !== "invalid") return;
  switch (error.reason) {
    case "cancel_coordination": return R.noLocks;
    case "cancel_pending": return error.message === R.otherTab ? R.otherTab : T.pending;
    case "cancel_stopped": return R.already;
    case "cancel_changed": return R.changed;
  }
}

function refusalMessage({ kind, reason }: VenueError) {
  // Local checks can block a new order, but cannot establish a reply to a sent stop.
  if (kind === "invalid" || kind === "locked" || kind === "config" || !definiteOrderFailure(kind)) return;
  if (kind === "rejected") {
    if (reason === "ProxyExpired") return DEVICE_TRADE.reason.expired;
    if (reason === "NotOrderOwner") return T.owner;
  }
  switch (kind) {
    case "rate_limited": return T.busy;
    case "venue_stopped": return T.halted;
    case "awaiting_recovery": return T.recovery;
    case "scope_expired": return DEVICE_TRADE.reason.expired;
    case "wrong_account": return DEVICE_TRADE.reason.wrongWallet;
    default: return T.refused;
  }
}

/** One explicit attempt. Never resend after a lost or unreadable reply. */
export function useStopWaitingTrade(id: number, canSend: () => boolean) {
  const trader = useTrader();
  const [stage, setStage] = useState<Stage>({ at: "review" });
  const live = useRef({ trader, canSend }); live.current = { trader, canSend };
  const mounted = useRef(false);
  const active = useRef<AbortController | null>(null);
  const attempted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current?.abort(); };
  }, []);

  const send = async (): Promise<void> => {
    if (!mounted.current || attempted.current) return;
    const owner = live.current.trader; const pair = owner.pair();
    if (!live.current.canSend()) { setStage({ at: "result", result: "unsent" }); attempted.current = true; return; }
    attempted.current = true;
    const stop = new AbortController(); active.current = stop;
    let sent = false;
    const check = () => {
      stop.signal.throwIfAborted();
      if (!mounted.current || owner.mainAddress !== live.current.trader.mainAddress ||
          owner.tradeAddress !== live.current.trader.tradeAddress || pair !== live.current.trader.pair() || !live.current.canSend()) {
        throw new Error("cancel context changed");
      }
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ended = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new Error("cancel deadline")), STOP_TRADE_TIMEOUT_MS);
    });
    setStage({ at: "sending" });
    let outcome: Result;
    try {
      const reply = await Promise.race([venueService().account(owner).cancel(String(id), {
        signal: stop.signal, beforeSign: check, beforeSend: () => { check(); sent = true; },
      }), ended]);
      outcome = confirmedStop(reply, id) ? { at: "result", result: "stopped", seq: reply.seq }
        : { at: "result", result: "unknown" };
    } catch (error) {
      const kind = error instanceof VenueError ? error.kind : null;
      const missing = kind === "no_such_order" || kind === "rejected" && error instanceof VenueError && error.reason === "OrderNotFound";
      const block = !sent && error instanceof VenueError && localBlock(error);
      const refusal = sent && !missing && error instanceof VenueError && refusalMessage(error);
      if (block) {
        outcome = { at: "result", result: "unsent", storageMessage: block };
      } else if (error instanceof VenueError && error.status === null &&
          (error.reason === "cancel_storage" || (sent && error.reason === "cancel_changed"))) {
        if (sent) outcome = { at: "result", result: "unknown", storageMessage: T.savedUnknown };
        else outcome = { at: "result", result: "unsent",
          storageMessage: kind === "config" ? T.savedReadFailed : error.message === R.full ? R.full : R.storageHelp };
      } else if (refusal) {
        outcome = { at: "result", result: "refused", refusalMessage: refusal };
      } else {
        outcome = { at: "result", result: !sent ? "unsent" : missing ? "missing" : "unknown" };
      }
    } finally { clearTimeout(timer); active.current = null; }
    if (mounted.current) setStage(outcome);
  };
  return { stage, send };
}
