import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Header } from "../../src/components/layout/Header";
import { Trade } from "../../src/pages/Trade";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
const textSize = params.get("text") ?? "100";
document.documentElement.style.fontSize = `${textSize}%`;

createRoot(document.getElementById("root")!).render(
  <MemoryRouter initialEntries={["/trading/UnitVQ?view=simple"]}>
    <div className="flex flex-col min-h-screen">
      <Header onOpenSettings={() => {}} onOpenMobileNav={() => {}} />
      <main className="flex-1 flex flex-col">
        {params.has("header") ? (
          <div style={{ height: 3000 }} />
        ) : (
          <Routes>
            <Route path="/trading/:id" element={<Trade />} />
          </Routes>
        )}
      </main>
    </div>
  </MemoryRouter>,
);
