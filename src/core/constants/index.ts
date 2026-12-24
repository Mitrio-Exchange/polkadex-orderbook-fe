export * from "./queryKeys";
export * from "./notifications";
export const DEFAULT_TRADING_VIEW_INTERVAL = "5";
export const DEFAULTBALANCESINTRONAME = "balancesIntro";
export const DEFAULTWALLETSINTRONAME = "WalletsIntro";

export const POLKADEX_ASSET = {
  name: "POLKADEX",
  ticker: "PDEX",
  id: "PDEX",
  decimal: 12,
};

export const defaultTicker = {
  market: "0-0",
  open: 0,
  close: 0,
  high: 0,
  low: 0,
  baseVolume: 0,
  quoteVolume: 0,
  currentPrice: 0,
  priceChangePercent24Hr: 0,
};

export const LOCAL_STORAGE_ID = {
  DEFAULT_TRADE_ACCOUNT: "default_trade_account",
  DEFAULT_MARKET: "default_market",
  DEFAULT_AVATAR: "default_avatar",
  DEFAULT_DISCLAIMER: "default_disclaimer",
};

export const MAX_DIGITS_AFTER_DECIMAL = 8;
export const MIN_DIGITS_AFTER_DECIMAL = 2;
export const ORDERBOOK_PRECISION = 8;

export const TradingView = {
  lastResolution: "tradingview.chart.lastUsedTimeBasedResolution",
};

export const RECENT_TRADES_LIMIT = 30;
export const DEFAULT_BATCH_LIMIT = 15;

export const OTHER_ASSET_EXISTENTIAL = 0.00000001;
export const AUTOSWAP_QUOTE_AMOUNT = 1.5;
export const GENESIS = [
  "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c",
  "0x91b171bb158e2d3848fa23a9f1c25182fb8e20313b2c1eb49219da7a70ce90c3",
  "0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9",
];

export const PALLET_ADDRESS =
  "esoEt6uZ3GuFV8EzKB2EAREe3KE9WuRVfmhK1RRtwffY78ArH";

export const EVM_TOKENS = ["GLMR"];

export const MINIMUM_PDEX_REQUIRED = 1;
export const ESTIMATED_FEE = 0.02;

