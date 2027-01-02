import { useEffect, useState } from "react";

const marketParams = new URLSearchParams(location.search);
const marketsList = marketParams.has("marketsList");
const dailyFigures = (marketsList || marketParams.has("tradeDaily")) && !marketParams.has("noDaily");
const recoverDepth = new URLSearchParams(location.search).has("recoverDepth");
const sizingBalance = new URLSearchParams(location.search).get("sizingBalance");
const scale = sizingBalance ? { decimal: 18 } : recoverDepth ? { decimal: 0 } : {};
const market = {
  ...((recoverDepth || sizingBalance) && { orderTerms: { lot: "1", tick: "1", minNotional: "1" } }),
  id: "native-local:7",
  name: marketsList ? "LONGASSETNAME/LONGQUOTENAME" : "Unit/VQ",
  last: marketParams.has("noLast") ? null : marketParams.has("preciseLast") ? "9007199254740993.000001" : "0.5",
  volume: dailyFigures ? 1234567 : null,
  price_change_percent_num: dailyFigures ? 2.5 : Number.NaN,
  baseAsset: { ...scale, id: "native", ticker: new URLSearchParams(location.search).has("longTradeUnits") ? "WWWWWWWWWWWW" : "Unit" },
  quoteAsset: { ...scale, id: "local:7", ticker: marketParams.has("advancedRecent") && marketParams.has("longTradeUnits") ? "DOT" : "VQ" },
};

export function useMarkets() {
  const [more, setMore] = useState<{ id: string; name: string }[]>();
  const [loading, setLoading] = useState(false);
  const params = new URLSearchParams(location.search);
  if (params.has("loadingMarkets")) return { list: [], loading: true, tickersRead: 0 };
  if (!params.has("recoverMarkets")) return { list: [market], loading: false, tickersRead: 1 };
  return {
    list: [market, ...more ?? []], loading, tickersRead: 1, isError: !more && !loading,
    retryMarkets: async () => {
      setLoading(true);
      setMore(await (await fetch("/layout-markets")).json());
      setLoading(false);
    },
  };
}
export const useOrderHistory = () => ({ orderHistory: [] });
const fundsParams = new URLSearchParams(location.search);
const fundsTab = fundsParams.has("fundsTab");
const showFunds = fundsTab || fundsParams.has("funds");
const balanceState = fundsParams.get("funds") || "ready";
export const useProfile = () => ({
  selectedAddresses: {
    mainAddress: new URLSearchParams(location.search).has("addFunds") ? "5" + "A".repeat(47) : new URLSearchParams(location.search).has("connected") ? "fixture-wallet-address" : "",
    tradeAddress: showFunds ? "fixture-trader" : "",
  },
});
const groupedNotices = () => {
  const fill = {
    message: "Order filled", description: "0.5 PDEX at 1.20 USDT. Check the completed trade in History.",
    type: "Success", active: true, href: "/wallet/activity", date: Date.now(),
  };
  return [{ ...fill, id: "copy" }, { ...fill, id: "original" },
    { message: "Older notice", id: "read", type: "Information", active: false }];
};
export const useSettingsProvider = () => ({
  notifications: new URLSearchParams(location.search).has("groupedNotices") ? groupedNotices()
    : new URLSearchParams(location.search).has("unreadNotices")
    ? ["Attention", "Loading", "Information"].map(type => ({ id: type, date: Date.now(), message: type, type, active: true }))
    : new URLSearchParams(location.search).has("notices")
    ? ["Success", "Error"].map(type => ({ id: type, date: Date.now(), message: type, type, active: false })) : [],
  onReadNotification() { document.documentElement.dataset.noticeAction = "read"; },
  onReadAllNotifications() { document.documentElement.dataset.noticeAction = "read-all"; },
  onRemoveNotification() { document.documentElement.dataset.noticeAction = "remove"; },
  onClearNotifications() { document.documentElement.dataset.noticeAction = "clear"; },
  onToogleConnectExtension() {},
});
const unconfirmed = fundsParams.get("transferCoin") === "unconfirmed";
const walletBalance = fundsParams.get("transferCoin") === "available";
const transferWallet = unconfirmed || walletBalance;
export const useConnectWalletProvider = () => ({
  localTradingAccounts: transferWallet ? [{}] : [],
  selectedWallet: transferWallet ? { address: "fixture-wallet-address" } : undefined,
  onLogout() {},
});
const book = new URLSearchParams(location.search).has("longBook")
  ? { asks: [["201", "3"]], bids: [["100", "9007199254740993.000000000000000001"], ["3", "0.125"]] }
  : { asks: [], bids: [] };
export const useSimpleBook = () => ({ levels: book, readCurrent: () => book, failed: false, retry() {} });
export const useBookLevels = () => ({ ...book, readCurrent: () => book });
export function useDepthBook() {
  const [data, setData] = useState<{ asks: string[][]; bids: string[][] }>();
  const [loading, setLoading] = useState(false);
  if (!recoverDepth) return { data: { asks: [], bids: [] }, isPending: false, isError: false, refetch: async () => {} };
  return {
    data, isPending: loading, isFetching: loading, isError: !loading && !data,
    refetch: async () => {
      setLoading(true);
      try {
        const reply = await fetch("/layout-depth");
        setData(reply.ok ? await reply.json() : undefined);
      } finally { setLoading(false); }
    },
  };
}
const transferCoin = new URLSearchParams(location.search).get("transferCoin");
// Control the shared list read separately from the two balance reads.
export function useFunds() {
  const [list, setList] = useState(fundsParams.get("coinList"));
  useEffect(() => {
    if (!fundsParams.has("coinList")) return;
    const start = () => setList("loading");
    const finish = () => setList("ready");
    window.addEventListener("fixture-read-coins", start);
    window.addEventListener("fixture-coins-ready", finish);
    return () => {
      window.removeEventListener("fixture-read-coins", start);
      window.removeEventListener("fixture-coins-ready", finish);
    };
  }, []);
  if (transferCoin === "loading") return { balances: [], loading: true };
  if (list === "loading") return { balances: [], assetsState: "loading", loading: false };
  if (list === "empty" || list === "failed") return { balances: [], assetsState: list === "empty" ? "ready" : "failed" };
  return fixtureFunds();
}
const fixtureFunds = () => (transferCoin || showFunds ||
  sizingBalance === "long" || sizingBalance === "zero") ? {
  assetsState: "ready", walletBalanceState: balanceState, tradingBalanceState: balanceState,
  onTheWay: fundsTab ? {
    toExchange: new Map([["local:7", "9007199254740993.00000000000000001"]]),
    toWallet: new Map([["local:7", null]]),
  } : undefined,
  balances: ["native", transferCoin ? "local:340282366920938463463374607431768211455" : "local:7"].map(id => ({
    asset: { id, ticker: (walletBalance && id === "native") || (fundsTab && id !== "native") ? "LONGASSETIDENTIFIER" : "UNIT", name: "Unit", decimal: 18 },
    freeText: sizingBalance === "zero" ? "0" : "9007199254740993.000000000000000001",
    reservedText: "0.000000000000000009", onChainBalance: walletBalance && id === "native" ? "9007199254740993.000000000000000001" : "3",
    walletTotalText: id === "native" ? "9007199254740993.000000000000000019" : "3" })),
} : { balances: [], tradingBalanceState: "loading" };
export function useRecentTrades() {
  const [state, setState] = useState(marketParams.has("recentRead") ? "loading" : "idle");
  useEffect(() => {
    if (!marketParams.has("recentRead")) return;
    const read = (event: Event) => setState((event as CustomEvent<string>).detail);
    window.addEventListener("fixture-recent-read", read);
    return () => window.removeEventListener("fixture-recent-read", read);
  }, []);
  const cached = state === "offline-cache" || state === "stale" || state === "refreshing";
  return {
    list: marketParams.has("advancedRecent")
      ? Array.from({ length: 21 }, (_, i) => ({ price: 123456789.25 - i, qty: 123456789.5 + i }))
      : cached || state === "ready" ? [{ price: 7.25, qty: 1 }] : [],
    loading: state === "loading",
    isPaused: state === "paused" || state === "offline-cache",
    isError: ["failed", "stale", "retrying", "refreshing"].includes(state),
    isFetching: state === "retrying" || state === "refreshing",
    refetch: () => setState(cached ? "refreshing" : "retrying"),
  };
}
export const useOrderReadiness = () => ({
  // Allow a valid draft to show its enabled button. Submission stays blocked.
  ready: new URLSearchParams(location.search).has("reviewReady"),
  state: new URLSearchParams(location.search).has("tradeHalted") ? "halted" : "open",
  halted: new URLSearchParams(location.search).has("tradeHalted"),
  checking: false, canSubmit: () => false, refresh: async () => {},
});
export const useOpenOrders = () => {
  const [state, setState] = useState(marketParams.has("recoverWaiting") ? "failed" : "ready");
  // Keep a cached order during a failed read to catch unsafe cancellation controls.
  const openOrders = marketParams.has("advancedWaiting") && state !== "empty" ? [{
    orderId: "61", market: { ...market, name: "LONGASSETNAME/LONGQUOTENAME" },
    side: marketParams.get("advancedWaiting") === "ask" ? "Ask" : "Bid",
    status: "OPEN", priceText: "9007199254740993.000001", remainingQuantity: "0.000000000001",
  }] : [];
  return {
    openOrders, isLoading: state === "loading", isError: state === "failed",
    refetch: async () => {
      setState("loading");
      const response = await fetch("/layout-waiting");
      setState(!response.ok ? "failed" : (await response.json()).empty ? "empty" : "ready");
    },
  };
};

const refused = () => { throw new Error("Layout fixtures cannot submit transactions"); };
export const useCreateOrder = () => ({
  mutateAsync: refused, isPending: new URLSearchParams(location.search).has("orderPending"),
});
export const useCancelOrder = () => ({
  ...useCreateOrder(), isPending: new URLSearchParams(location.search).has("singlePending"),
});
export const useCancelAllOrders = useCreateOrder;
export const useSimpleOrder = () => ({ mutateAsync: refused });
export const useProxyAccounts = () => [];

export const useOrderbookService = () => ({
  assets: [],
  enable: async () => { window.dispatchEvent(new Event("fixture-read-coins")); },
});

export const useDeposit = () => ({ mutateAsync: refused });
// No wallet or network access. Only the transfer action fixture can release
// the pending state and it can only report an unconfirmed outcome.
function unconfirmedSend() {
  const stats = document.documentElement.dataset;
  stats.fixtureSends = String(Number(stats.fixtureSends ?? 0) + 1);
  return new Promise(resolve => {
    window.addEventListener("fixture-transfer-unknown", () => {
      resolve({ state: "unknown", hash: "0x" + "aB12".repeat(16) });
    }, { once: true });
  });
}
export const useWithdraw = () => ({ mutateAsync: unconfirmed ? unconfirmedSend : refused });
export const useLocalDepositLimit = () => ({ limit: null });
export const useDepositRecovery = () => ({ attempt: null });
export const useTransactionFee = () => ({});
export const useNativeApi = () => ({});
