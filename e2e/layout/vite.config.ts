import { defineConfig, type Alias } from "vite";
import { fileURLToPath } from "node:url";
import appConfig from "../../vite.config";

// Layout-only harness: use the shipping components, stylesheet and Vite resolver.
// Only data providers and the trading body are replaced; no network or signing.
export default defineConfig((env) => {
  const config = appConfig(env);
  const mocks = new Map([
    ["@orderbook/core/hooks/useDepositRecovery", "providers"],
    ["@orderbook/core/hooks/useLocalDepositLimit", "providers"],
    ["@orderbook/core/providers/public/nativeApi", "providers"],
    ["@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", "providers"],
    ["@/lib/chart/datafeed", "chart-provider"],
    ["@orderbook/core/hooks", "providers"],
    ["@orderbook/core/hooks/useOrderReadiness", "providers"],
    ["@/components/trading/PriceChart", "body"],
    ["@orderbook/core/providers/user/profile", "providers"],
    ["@orderbook/core/providers/public/settings", "providers"],
    ["@orderbook/core/providers/user/connectWalletProvider", "providers"],
    ["@orderbook/core/hooks/venueQueries", "waiting-provider"],
    ["@orderbook/core/hooks/useWaitingTrades", "waiting-provider"],
    ["@orderbook/core/hooks/useStopWaitingTrade", "waiting-provider"],
    ["@orderbook/core/hooks/useOrderRecovery", "waiting-provider"],
    ["@orderbook/core/hooks/useCancelRecovery", "waiting-provider"],
    ["@/lib/account/useSigningGate", "waiting-provider"],
    ["@/components/wallet/TransferForm", "body"],
    ["@/components/wallet/RestoredFundingTracker", "body"],
    ["@/features/simpleTrade/SimpleTrade", "body"],
    ["@/features/simpleTrade/SetPriceTrade", "body"],
    ["@/components/trading/OrderRecovery", "body"],
    ["@/pages/History", "body"],
    ["@/pages/Wallet", "body"],
  ]);
  return {
    ...config,
    define: { ...config.define, "import.meta.env.VITE_INDEXER_URL": JSON.stringify("/layout-order-index") },
    resolve: { ...config.resolve, alias: [
      ...[...mocks].map(([id, mock]) => ({
        find: new RegExp(`^${id}$`),
        replacement: fileURLToPath(new URL(`./${mock}.tsx`, import.meta.url)),
      })),
      ...(config.resolve!.alias as Alias[]),
    ] },
    publicDir: false,
    build: {
      ...config.build,
      outDir: "e2e/.run/layout-dist",
      rollupOptions: { input: "e2e/layout/index.html" },
    },
    preview: { host: "127.0.0.1", port: 5192, strictPort: true, proxy: {} },
  };
});
