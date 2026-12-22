import { useEffect, useRef, useState } from "react";
import { CANCEL_RECOVERY as R } from "@/copy/cancelRecovery";
import { STOP_TRADE as T } from "@/copy/stopTrade";
import { VenueError, definiteOrderFailure } from "@/venue/errors";
import { confirmedStop, STOP_TRADE_TIMEOUT_MS, type StopTradeResult } from "@/lib/trade/stopTrade";
import { venueService } from "../utils/orderbookService/venue/service";
import { useTrader } from "./venueQueries";

type Result = { at: "result"; result: StopTradeResult; seq?: number; storageMessage?: string };
type Stage = { at: "review" } | { at: "sending" } | Result;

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
      if (error instanceof VenueError && error.status === null &&
          (error.reason === "cancel_storage" || (sent && error.reason === "cancel_changed"))) {
        if (sent) outcome = { at: "result", result: "unknown", storageMessage: T.savedUnknown };
        else outcome = { at: "result", result: "unsent",
          storageMessage: kind === "config" ? T.savedReadFailed : error.message === R.full ? R.full : R.storageHelp };
      } else {
        outcome = { at: "result", result: !sent ? "unsent" : missing ? "missing"
          : kind && definiteOrderFailure(kind) ? "refused" : "unknown" };
      }
    } finally { clearTimeout(timer); active.current = null; }
    if (mounted.current) setStage(outcome);
  };
  return { stage, send };
}
