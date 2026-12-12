import { useState } from "react";
const mainAddress = "0x" + "ab".repeat(32);
export const useTrader = () => ({ mainAddress, tradeAddress: mainAddress });
const lockedPair = { isLocked: true, unlock: () => { throw Error("Fixture stays locked"); } };
export const useSigningGate = () => {
  const [open, setOpen] = useState(false);
  const params = new URLSearchParams(location.search);
  return {
    issue: null, unlockFor: open ? "fixture" : null, pair: lockedPair,
    blocked: params.has("blockedCancel") ? "Check this device before cancelling." : null,
    run: () => {
      if (!params.has("lockedCancel")) throw Error("Fixture cannot sign");
      setOpen(true);
    },
    onDismiss: () => setOpen(false),
    onUnlocked: () => { throw Error("Fixture cannot sign"); },
  };
};
export const useStopWaitingTrade = () => { throw Error("Fixture cannot stop orders"); };
export const useCancelRecovery = () => ({ attempts: [] });
export const useWaitingTrades = () => {
  const rows = new URLSearchParams(location.search).has("gone") ? [] :
    [{ id: 23, side: "sell", price: "2", remaining: "1", held: "1" }];
  return { state: rows.length ? "ready" : "empty", identity: mainAddress, refresh: async () => {},
    query: { data: { seq: 30, complete: true, checkedAt: Date.now(), rows } } };
};
