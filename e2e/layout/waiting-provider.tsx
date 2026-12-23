import { useEffect, useState } from "react";
const mainAddress = "0x" + "ab".repeat(32);
export const useTrader = () => ({ mainAddress, tradeAddress: mainAddress });
// The saved read and stop fixtures use simulated actions only.
const simulatedStops = new WeakSet<() => void>();
const lockedPair = { isLocked: true, unlock: () => { throw Error("Fixture stays locked"); } };
export const useSigningGate = () => {
  const [open, setOpen] = useState(false);
  const params = new URLSearchParams(location.search);
  return {
    issue: null, unlockFor: open ? "fixture" : null, pair: lockedPair,
    blocked: params.has("blockedCancel") ? "Check this device before cancelling." : null,
    run: (action: () => void) => {
      if (params.has("savedStop") && params.has("checkRead") && !params.has("lockedCancel")) return action();
      if (params.has("stopReview") && simulatedStops.has(action)) return action();
      if (!params.has("lockedCancel")) throw Error("Fixture cannot sign");
      setOpen(true);
    },
    onDismiss: () => {
      setOpen(false);
      window.dispatchEvent(new Event("dismiss-layout-unlock"));
    },
    onUnlocked: () => { throw Error("Fixture cannot sign"); },
  };
};
export const useStopWaitingTrade = () => {
  const [done, setDone] = useState(false);
  const send = () => setDone(true);
  simulatedStops.add(send);
  return { stage: done ? { at: "result", result: "unknown" } : { at: "review" }, send };
};
export const useCancelRecovery = () => {
  const params = new URLSearchParams(location.search);
  const [failed, setFailed] = useState(params.has("stopReadError"));
  const [read, setRead] = useState("");
  const [closed, setClosed] = useState(false);
  const [change, setChange] = useState("");
  useEffect(() => {
    const update = (event: Event) => {
      const kind = (event as CustomEvent<string>).detail;
      setChange(kind);
      if (kind === "failure" || kind === "success") setRead(kind);
      if (kind === "removed") setRead("");
      if (kind === "unreadable") setFailed(true);
    };
    window.addEventListener("change-saved-stop", update);
    return () => window.removeEventListener("change-saved-stop", update);
  }, []);
  const attempts = params.has("savedStop") && !closed && change !== "removed"
    ? [{ id: change === "replacement" ? "new" : "saved", orderId: change === "replacement" ? 24 : 23,
      state: (params.has("lockedCancel") || params.has("checkRead")) && change !== "receipt" ? "pending" : "stopped" }] : [];
  const check = () => {
    document.body.dataset.checks = String(Number(document.body.dataset.checks ?? 0) + 1);
    setRead("busy");
  };
  const action = read ? { id: "saved", kind: "check", busy: read === "busy", failed: read === "failure",
    result: read === "success" ? { state: "waiting", checkedAt: 1700000000000 } : undefined } : null;
  return { attempts, failed, check, action, refresh: () => setFailed(false), acknowledge: () => setClosed(true) };
};
export const useWaitingTrades = () => {
  const params = new URLSearchParams(location.search);
  const [isFetching, setFetching] = useState(false);
  const rows = params.has("gone") ? [] : params.has("manyTrades")
    ? Array.from({ length: 22 }, (_, i) => ({ id: 22 - i, side: "sell", price: "2", remaining: "1", held: "1" })) :
    [{ id: 23, side: "sell", price: new URLSearchParams(location.search).has("stopReview") ? "2.123456789123456789" : "2", remaining: "1", held: "1" }];
  return { state: rows.length ? "ready" : "empty", identity: mainAddress, refresh: async () => {
      if (!params.has("manyTrades")) return;
      if (isFetching) throw Error("Duplicate waiting read");
      setFetching(true);
      await new Promise(resolve => window.addEventListener("finish-waiting-read", resolve, { once: true }));
      setFetching(false);
    },
    query: { isFetching, data: { seq: 30, complete: true, checkedAt: Date.now(), rows } } };
};

export const useOrderRecovery = () => {
  const [updateKind, setUpdateKind] = useState("");
  const matched = updateKind === "match-saved-order";
  useEffect(() => {
    const update = (event: Event) => setUpdateKind(event.type);
    window.addEventListener("clear-saved-order", update);
    window.addEventListener("fail-saved-order", update);
    window.addEventListener("match-saved-order", update);
    window.addEventListener("replace-saved-order", update);
    return () => {
      window.removeEventListener("clear-saved-order", update);
      window.removeEventListener("fail-saved-order", update);
      window.removeEventListener("match-saved-order", update);
      window.removeEventListener("replace-saved-order", update);
    };
  }, []);
  return {
    acknowledge: async () => setUpdateKind("clear-saved-order"),
    attempt: updateKind === "clear-saved-order" ? null : { state: matched ? "matched" : "pending", match: matched ? { outcome: "closed" } : null,
      body: { client_id: "0x" + (updateKind === "replace-saved-order" ? "22" : "11").repeat(16), market: "native_local:4294967295" } },
    failed: updateKind === "fail-saved-order" || (!updateKind && new URLSearchParams(location.search).has("readError")),
    refresh: () => setUpdateKind("read-saved-order"),
    checking: false, checkFailed: false,
  };
};
