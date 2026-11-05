import type { Extrinsic } from "./chain";
import type { RemovalReceipt } from "@/lib/account/deviceRemoval";

// Only a finalized dispatch error proves refusal. A timeout or dropped socket
// may follow delivery, so it always leaves the durable request pending.
export const sendRemoval = (signed: Extrinsic): Promise<RemovalReceipt> => new Promise((resolve) => {
  let finished = false;
  let unsubscribe: (() => void) | undefined;
  const close = (stop: () => void) => {
    try { stop(); } catch { /* A closed socket must not erase an already observed receipt. */ }
  };
  const finish = (result: RemovalReceipt) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    resolve(result);
    if (unsubscribe) close(unsubscribe);
  };
  const timer = setTimeout(() => finish("unknown"), 45_000);
  try {
    signed.send(({ status, events, dispatchError }) => {
      if (status.isFinalized) {
        const failed = dispatchError || events.some(({ event }) => event.section === "system" && event.method === "ExtrinsicFailed");
        const passed = events.some(({ event }) => event.section === "system" && event.method === "ExtrinsicSuccess");
        finish(failed ? "failed" : passed ? "finalized" : "unknown");
      } else if (status.isInvalid || status.isDropped || status.isUsurped || status.isFinalityTimeout) finish("unknown");
    }).then((stop) => {
      if (finished) close(stop); else unsubscribe = stop;
    }).catch(() => finish("unknown"));
  } catch { finish("unknown"); }
});
