import { Routes, Route, Navigate } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { Landing } from "@/pages/Landing";
import { Trade } from "@/pages/Trade";
import { Markets } from "@/pages/Markets";
import { Deposit } from "@/pages/Deposit";
import { Transfer } from "@/pages/Transfer";
import { Bridge } from "@/pages/Bridge";
import { Swap } from "@/pages/Swap";
import { Balances } from "@/pages/Balances";
import { History } from "@/pages/History";
import { Rewards } from "@/pages/Rewards";

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Landing />} />
        <Route path="/trading/:id" element={<Trade />} />
        <Route path="/trading" element={<Navigate to="/trading/PDEXUSDT" replace />} />
        <Route path="/markets" element={<Markets />} />
        <Route path="/deposit" element={<Deposit />} />
        <Route path="/withdraw" element={<Deposit />} />
        <Route path="/transfer" element={<Transfer />} />
        <Route path="/bridge" element={<Bridge />} />
        <Route path="/swap" element={<Swap />} />
        <Route path="/balances" element={<Balances />} />
        <Route path="/activity" element={<History />} />
        <Route path="/history" element={<Navigate to="/activity" replace />} />
        <Route path="/rewards" element={<Rewards />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
