import { useState } from "react";
import { Outlet, NavLink } from "react-router-dom";
import { RiCloseLine } from "@remixicon/react";

import { HelpLink } from "@/components/common/HelpLink";
import { Header } from "./Header";
import { LockedNotice } from "@/components/account/LockedNotice";
import { ConnectionBanner } from "@/components/common/ConnectionBanner";
import { SettingsPanel } from "./SettingsPanel";
import { ConnectWallet } from "@/features/connect/ConnectWallet";
import { cn } from "@/ui";
import { mobileNav, PRIMARY_NAV } from "@/lib/routes/nav";
import { LegalLinks } from "@/components/common/LegalLinks";
import { HOME } from "@/copy/home";
import { SHELL } from "@/copy/shell";


export function AppShell() {
  const [settings, setSettings] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex flex-col min-h-screen">
      <ConnectionBanner />
      <Header onOpenSettings={() => setSettings(true)} onOpenMobileNav={() => setDrawerOpen(true)} />
      <LockedNotice />
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2">
        <LegalLinks />
        <HelpLink />
      </footer>

      <nav aria-label={HOME.mainPages} className="sticky bottom-0 z-20 focus-within:z-[31] max-h-[40dvh] overflow-y-auto grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
        {PRIMARY_NAV.map(item => (
          <NavLink key={item.to} to={item.to} end={item.to === "/"}
            className={({ isActive }) => cn("flex min-h-12 items-center justify-center px-1 py-2 text-center text-sm font-semibold border-b-2",
              isActive ? "bg-surface-2 text-text border-accent" : "text-muted border-transparent")}>
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* global overlays */}
      <ConnectWallet />
      <SettingsPanel open={settings} onClose={() => setSettings(false)} />

      {/* mobile nav drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="absolute right-0 top-0 h-full w-72 bg-surface border-l border-border p-4 flex flex-col gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button onClick={() => setDrawerOpen(false)} className="w-9 h-9 grid place-items-center text-muted" aria-label={SHELL.closeMenu}>
                <RiCloseLine className="w-5 h-5" />
              </button>
            </div>
            {mobileNav().map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                onClick={() => setDrawerOpen(false)}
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
            {/* Pushed to the bottom of the drawer: present, and not competing
                with the navigation above it. See LegalLinks for why these are
                in the overlays rather than a footer. */}
            <LegalLinks className="mt-auto px-3 pt-4 border-t border-border" />
          </div>
        </div>
      )}
    </div>
  );
}
