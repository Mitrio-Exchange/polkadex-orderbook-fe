// The ticker was read, but it has no daily figures.
const market = {
  id: "native-local:7",
  name: "Unit/VQ",
  last: "0.5",
  volume: null,
  price_change_percent_num: Number.NaN,
  baseAsset: { id: "native", ticker: "Unit" },
  quoteAsset: { id: "local:7", ticker: "VQ" },
};

export const useMarkets = () => ({ list: [market], loading: false, tickersRead: 1 });
export const useProfile = () => ({
  selectedAddresses: {
    mainAddress: new URLSearchParams(location.search).has("connected") ? "fixture-wallet-address" : "",
    tradeAddress: "",
  },
});
export const useSettingsProvider = () => ({ notifications: [], onToogleConnectExtension() {} });
export const useConnectWalletProvider = () => ({ localTradingAccounts: [], onLogout() {} });
export const useBookLevels = () => ({ asks: [], bids: [] });
export const useDepthBook = () => ({ data: { asks: [], bids: [] }, isPending: false, isError: false });
export const useOrderHistory = () => ({ orderHistory: [] });
export const useTradeHistory = () => ({ trades: [] });
export const useTransactions = () => ({ deposits: [], allWithdrawals: [] });
export const useFunds = () => ({ balances: [], tradingBalanceState: "loading" });
export const useRecentTrades = () => ({ list: [] });
export const useOpenOrders = () => ({ openOrders: [] });

const refused = () => { throw new Error("Layout fixtures cannot submit transactions"); };
export const useCreateOrder = () => ({ mutateAsync: refused });
export const useCancelOrder = useCreateOrder;
export const useCancelAllOrders = useCreateOrder;
