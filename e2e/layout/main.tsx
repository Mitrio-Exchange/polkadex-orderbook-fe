import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Header } from "../../src/components/layout/Header";
import { Trade } from "../../src/pages/Trade";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IndexedOrderExport } from "../../src/components/wallet/IndexedHistoryExport";
import orderFixture from "../../src/lib/indexer/fixtures/myOrders.json";
import health from "../../src/lib/indexer/fixtures/health.json";
import { Wallet } from "../../src/pages/Wallet";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
const textSize = params.get("text") ?? "100";
document.documentElement.style.fontSize = `${textSize}%`;

const order = orderFixture.data.venueOrders.nodes[0];
const orderDate = new Date(Number(order.tsMs));

createRoot(document.getElementById("root")!).render(
  <MemoryRouter initialEntries={[params.has("funds") ? "/wallet" : "/trading/UnitVQ?view=simple"]}>
    <div className="flex flex-col min-h-screen">
      <Header onOpenSettings={() => {}} onOpenMobileNav={() => {}} />
      <main className="flex-1 flex flex-col">
        {params.has("orders") ? (
          <QueryClientProvider client={new QueryClient()}>
            <IndexedOrderExport url="/layout-order-index" genesis={health.data._metadata.genesisHash}
              account={order.account} from={orderDate} through={orderDate} />
          </QueryClientProvider>
        ) : params.has("header") ? (
          <div style={{ height: 3000 }} />
        ) : (
          <Routes>
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/trading/:id" element={<Trade />} />
          </Routes>
        )}
      </main>
    </div>
  </MemoryRouter>,
);
