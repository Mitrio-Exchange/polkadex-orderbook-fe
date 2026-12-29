import { useId, useRef, useState } from "react";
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

export function Header({ onOpenSettings, onOpenMobileNav }: { onOpenSettings: () => void; onOpenMobileNav: () => void }) {
  const navigate = useNavigate();
  const { onToogleConnectExtension } = useSettingsProvider();
  const { selectedAddresses } = useProfile();
  const { onLogout } = useConnectWalletProvider();
  const walletButton = useRef<HTMLButtonElement>(null);
  const walletId = useId();
  const actionsId = useId();
  const [menu, setMenu] = useState(false);
  const dismissWallet = () => {
    setMenu(false);
    walletButton.current?.focus();
  };
  const connected = useIsConnected();

  return (
    // Wraps at large text (WCAG 1.4.10): one 56px row otherwise, and at 200% on a phone the buttons
    // move under the logo instead of pushing every page sideways.
    <header className="max-md:[&_:is(a,button)]:min-h-[44px] max-md:[&_:is(a,button)]:min-w-[44px] relative md:sticky md:top-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-[16px] py-2 min-h-14 border-b border-border bg-bg">
      <div className="flex items-center gap-3 lg:gap-6">
        <Link className="inline-flex items-center justify-center" to="/" aria-label={SHELL.home(BRAND.name)}>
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
                  "px-2 lg:px-3 py-1.5 rounded-lg text-sm font-semibold transition",
                  isActive ? "text-text bg-surface-2" : "text-muted hover:text-text"
                )
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="ml-auto max-w-full flex flex-wrap items-center gap-2">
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
          there is no other route to the notification history. The phone header gives both icon buttons the same touch target.

          Shown whether or not a wallet is connected. The panel explains what
          will appear in it, which is more use than a control that comes and
          goes (learnings 5.8 row one).
        */}
        <NotificationsPanel />
        {connected ? (
          <div
            className="md:relative"
            onKeyDown={(event) => {
              if (menu && event.key === "Escape") dismissWallet();
            }}
            onBlur={(event) => {
              // A pointer press can blur to nowhere before the item receives its click.
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false);
            }}
          >
            <button
              id={walletId}
              ref={walletButton}
              onClick={() => setMenu((v) => !v)}
              aria-controls={menu ? actionsId : undefined}
              aria-expanded={menu}
              aria-label={SHELL.wallet(trunc(selectedAddresses.mainAddress))}
              className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl bg-surface-2 border border-border text-sm font-semibold"
            >
              <span className="w-5 h-5 rounded-full bg-muted" />
              <span className="mono hidden sm:inline">{trunc(selectedAddresses.mainAddress)}</span>
              <RiArrowDownSLine className="w-4 h-4 text-muted" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={dismissWallet} />
                <div
                  id={actionsId}
                  role="group"
                  aria-labelledby={walletId}
                  className="absolute right-[16px] md:right-0 mt-2 w-56 max-w-[calc(100vw-32px)] z-20 bg-surface border border-border rounded-xl shadow-2xl overflow-hidden"
                >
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
                    onClick={() => { setMenu(false); onLogout?.(); navigate("/"); }}
                  />
                </div>
              </>
            )}
          </div>
        ) : (
          <Button size="sm" className="min-h-[44px] max-w-full px-[12px] [overflow-wrap:anywhere]" onClick={() => onToogleConnectExtension(true)}>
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
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 w-full px-4 py-3 text-sm font-medium hover:bg-surface-2 transition text-left text-text focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
    >
      <span className="grid place-items-center shrink-0 w-6 h-6 opacity-70">{icon}</span>
      {label}
    </button>
  );
}
