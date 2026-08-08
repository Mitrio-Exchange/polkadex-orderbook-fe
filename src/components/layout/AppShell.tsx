import { useState } from "react";
import { Outlet, NavLink } from "react-router-dom";
import { RiCloseLine } from "@remixicon/react";

import { Header } from "./Header";
import { SettingsPanel } from "./SettingsPanel";
import { ConnectWallet } from "@/features/connect/ConnectWallet";
import { cn } from "@/ui";

const MOBILE_NAV = [
  { to: "/trading/PDEXUSDT", label: "Trade" },
  { to: "/markets", label: "Markets" },
  { to: "/deposit", label: "Deposit" },
  { to: "/bridge", label: "Bridge" },
  { to: "/swap", label: "Buy / Swap" },
  { to: "/balances", label: "Balances" },
  { to: "/history", label: "History" },
  { to: "/rewards", label: "Rewards" },
];

export function AppShell() {
  const [settings, setSettings] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  return (
    <div className="flex flex-col min-h-screen">
      <Header onOpenSettings={() => setSettings(true)} onOpenMobileNav={() => setMobileNav(true)} />
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>

      {/* global overlays */}
      <ConnectWallet />
      <SettingsPanel open={settings} onClose={() => setSettings(false)} />

      {/* mobile nav drawer */}
      {mobileNav && (
        <div className="fixed inset-0 z-50 md:hidden" onClick={() => setMobileNav(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="absolute right-0 top-0 h-full w-72 bg-surface border-l border-border p-4 flex flex-col gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button onClick={() => setMobileNav(false)} className="w-9 h-9 grid place-items-center text-muted">
                <RiCloseLine className="w-5 h-5" />
              </button>
            </div>
            {MOBILE_NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                onClick={() => setMobileNav(false)}
                className={({ isActive }) =>
                  cn(
                    "px-3 py-3 rounded-lg text-sm font-semibold",
                    isActive ? "bg-surface-2 text-text" : "text-muted"
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
