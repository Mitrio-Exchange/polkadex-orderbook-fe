const mainAddress = "0x" + "ab".repeat(32);
export const useTrader = () => ({ mainAddress, tradeAddress: mainAddress });
export const useSigningGate = () => ({ issue: null, unlockFor: null, run: () => { throw Error("Fixture cannot sign"); } });
export const useStopWaitingTrade = () => { throw Error("Fixture cannot stop orders"); };
export const useCancelRecovery = () => ({ attempts: [] });
export const useWaitingTrades = () => {
  const rows = new URLSearchParams(location.search).has("gone") ? [] :
    [{ id: 23, side: "sell", price: "2", remaining: "1", held: "1" }];
  return { state: rows.length ? "ready" : "empty", identity: mainAddress, refresh: async () => {},
    query: { data: { seq: 30, complete: true, checkedAt: Date.now(), rows } } };
};
