// Ship the normal app bundle with a deterministic public market list for the two-browser fixture.
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import appConfig from "../../vite.config";

export default defineConfig(env => {
  const app = appConfig(env);
  const catalog = fileURLToPath(new URL("./markets.ts", import.meta.url));
  return {
    ...app,
    plugins: [...(app.plugins ?? []), {
      name: "wallet-draft-market-fixture",
      enforce: "pre" as const,
      resolveId(id, importer) {
        if (id.endsWith("/src/config/bridge") && importer?.endsWith("/src/pages/Bridge.tsx"))
          return fileURLToPath(new URL("./coin-choices.ts", import.meta.url));
        if (importer?.endsWith("/src/pages/TradingAccounts.tsx") &&
            (id.endsWith("/src/core/providers/user/connectWalletProvider") || id.endsWith("/src/core/hooks/useDeviceAccess")))
          return fileURLToPath(new URL("./device-access.tsx", import.meta.url));
        if (id.endsWith("/src/lib/chart/datafeed") && importer?.endsWith("/src/components/trading/PriceChart.tsx"))
          return fileURLToPath(new URL("./chart-feed.ts", import.meta.url));
        if (id.endsWith("/src/components/trading/OrderSizingControls") && importer?.endsWith("/src/pages/Trade.tsx"))
          return fileURLToPath(new URL("./sizing.tsx", import.meta.url));
        if (id.endsWith("/src/core/hooks") && importer?.endsWith("/src/components/trading/OrderSizingControls.tsx"))
          return fileURLToPath(new URL("./sizing-funds.tsx", import.meta.url));
        if (id === "../utils/orderbookService/venue/service" && importer?.endsWith("/src/core/hooks/useDeviceAccess.ts"))
          return fileURLToPath(new URL("./device-service.ts", import.meta.url));
        if (id === "../utils/orderbookService/venue/service" && importer?.endsWith("/src/core/hooks/useBookLevels.ts"))
          return fileURLToPath(new URL("./book-service.ts", import.meta.url));
        if (id === "./recoveryNodeConnection" && importer?.endsWith("/venue/exitRecovery.ts"))
          return fileURLToPath(new URL("./exit-node.ts", import.meta.url));
        if (id === "./useMarkets" && importer?.endsWith("/src/core/hooks/index.ts")) return catalog;
      },
    }],
    build: { ...app.build, outDir: "e2e/.run/wallet-draft-app" },
    preview: { host: "127.0.0.1", port: 5197, strictPort: true, proxy: {} },
  };
});
