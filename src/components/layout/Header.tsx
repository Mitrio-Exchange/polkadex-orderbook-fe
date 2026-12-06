import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  RiArrowDownSLine,
  RiSettings3Line,
  RiLogoutBoxRLine,
  RiShieldKeyholeLine,
  RiMenuLine,
} from "@remixicon/react";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";

import { Button, cn } from "@/ui";
import { BRAND } from "@/config/brand";
import { trunc } from "@/lib/format";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { WALLET } from "@/lib/routes/wallet";
import { desktopNav } from "@/lib/routes/nav";
import { Logo } from "./Logo";
import { NotificationsPanel } from "@/components/common/NotificationsPanel";
import { SHELL } from "@/copy/shell";

// No "Home" entry. "/" redirects to /markets (AD-15), so a Home link is a
// no-op that returns you to the page you are already on - it looked broken
// because functionally it was. The logo is the home affordance, and it still
// works: it points at "/" and the redirect takes it to the product.

export function Header({ onOpenSettings, onOpenMobileNav }: { onOpenSettings: () => void; onOpenMobileNav: () => void }) {
  const navigate = useNavigate();
  const { onToogleConnectExtension } = useSettingsProvider();
  const { selectedAddresses } = useProfile();
  const { onLogout } = useConnectWalletProvider();
  const [menu, setMenu] = useState(false);
  const connected = useIsConnected();

  return (
    // Wraps at large text (WCAG 1.4.10): one 56px row otherwise, and at 200% on a phone the buttons
    // move under the logo instead of pushing every page sideways.
    <header className="relative md:sticky md:top-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 min-h-14 border-b border-border bg-bg">
      <div className="flex items-center gap-6">
        <Link to="/" aria-label={SHELL.home(BRAND.name)}>
          <Logo withWordmark={false} className="md:hidden" />
          <Logo className="hidden md:inline-flex" />
        </Link>
        <nav className="hidden md:flex items-center gap-1">
          {desktopNav().map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              className={({ isActive }) =>
                cn(
                  "px-3 py-1.5 rounded-lg text-sm font-semibold transition",
                  isActive ? "text-text bg-surface-2" : "text-muted hover:text-text"
                )
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/*
          On smaller screens, Funds in the navigation leads to the same action.
          Keep this shortcut for desktops so the tablet header fits on one row.
        */}
        {connected && (
          <span className="hidden lg:inline-flex">
            <Button variant="secondary" size="sm" onClick={() => navigate(WALLET.deposit)}>
              {SHELL.addFunds}
            </Button>
          </span>
        )}
        {/*
          AT EVERY WIDTH, not hidden on mobile. Learnings 3.6: hiding something
          at a breakpoint assumes the other size has another route to it, and
          there is no other route to the notification history. It is a 36px icon
          button, the same footprint as the hamburger beside it.

          Shown whether or not a wallet is connected. The panel explains what
          will appear in it, which is more use than a control that comes and
          goes (learnings 5.8 row one).
        */}
        <NotificationsPanel />
        {connected ? (
          <div className="relative">
            <button
              onClick={() => setMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label={SHELL.wallet(trunc(selectedAddresses.mainAddress))}
              className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl bg-surface-2 border border-border text-sm font-semibold"
            >
              <span className="w-5 h-5 rounded-full bg-accent" />
              <span className="mono hidden sm:inline">{trunc(selectedAddresses.mainAddress)}</span>
              <RiArrowDownSLine className="w-4 h-4 text-muted" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="absolute right-0 mt-2 w-56 z-20 bg-surface border border-border rounded-xl shadow-2xl overflow-hidden">
                  {/*
                    docs/UX.md 1 names the account menu's items: Settings,
                    This device, Help, Status, Legal, Disconnect. "Wallet" went
                    to Funds, which the bar already links. Help and Status do
                    not exist yet; Legal is in the mobile drawer and Settings.
                  */}
                  <MenuItem icon={<RiShieldKeyholeLine />} label={SHELL.thisDevice} onClick={() => { setMenu(false); navigate(WALLET.accounts); }} />
                  <MenuItem icon={<RiSettings3Line />} label={SHELL.settings} onClick={() => { setMenu(false); onOpenSettings(); }} />
                  <div className="border-t border-border" />
                  <MenuItem
                    icon={<RiLogoutBoxRLine />}
                    label={SHELL.disconnect}
                    danger
                    onClick={() => { setMenu(false); onLogout?.(); navigate("/"); }}
                  />
                </div>
              </>
            )}
          </div>
        ) : (
          <Button size="sm" onClick={() => onToogleConnectExtension(true)}>
            {SHELL.connect}
          </Button>
        )}
        <button className="md:hidden grid place-items-center w-9 h-9 text-muted" onClick={onOpenMobileNav} aria-label={SHELL.openMenu}>
          <RiMenuLine className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 w-full px-4 py-3 text-sm font-medium hover:bg-surface-2 transition text-left",
        danger ? "text-down" : "text-text"
      )}
    >
      <span className="w-4 h-4 opacity-70">{icon}</span>
      {label}
    </button>
  );
}
