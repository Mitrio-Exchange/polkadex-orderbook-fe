import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
import { currentNavItem, desktopNav } from "@/lib/routes/nav";
import { Logo } from "./Logo";
import { NotificationsPanel } from "@/components/common/NotificationsPanel";
import { SHELL } from "@/copy/shell";

export function Header({ onOpenSettings, onOpenMobileNav }: { onOpenSettings: () => void; onOpenMobileNav: () => void }) {
  const navigate = useNavigate();
  const current = currentNavItem(useLocation().pathname);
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
  const actions = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ up: false, down: false });

  // A wrapped sticky header can leave less than one row below the wallet.
  // Move the same disclosure above the opener when that side has more room.
  useLayoutEffect(() => {
    const opener = walletButton.current;
    const panel = actions.current;
    if (!menu || !opener || !panel) return;
    const updateCues = () => {
      // scrollTop can be fractional while both heights are rounded.
      const up = panel.scrollTop > 1;
      const down = panel.scrollHeight - panel.clientHeight - panel.scrollTop > 1;
      setMore(prev => prev.up === up && prev.down === down ? prev : { up, down });
    };
    const place = () => {
      const box = opener.getBoundingClientRect();
      const below = window.innerHeight - box.bottom - 8;
      const above = box.top - 8;
      // Use the content height plus borders, independent of the last cap.
      // Otherwise the observer could flip the panel back after it shrinks.
      const openAbove = below < panel.scrollHeight + 2 && above > below;
      panel.toggleAttribute("data-above", openAbove);
      panel.style.setProperty("--wallet-room", `${Math.floor(openAbove ? above : below)}px`);
      const active = document.activeElement;
      if (active instanceof HTMLElement && panel.contains(active)) {
        const bounds = panel.getBoundingClientRect();
        const row = active.getBoundingClientRect();
        if (row.bottom > bounds.bottom) panel.scrollTop += Math.ceil(row.bottom - bounds.bottom);
        else if (row.top < bounds.top) panel.scrollTop -= Math.ceil(bounds.top - row.top);
      }
      updateCues();
    };
    place();
    panel.addEventListener("scroll", updateCues);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(opener.closest("header")!);
    observer?.observe(panel);
    window.addEventListener("resize", place);
    return () => {
      panel.removeEventListener("scroll", updateCues);
      observer?.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [menu, connected]);

  return (
    // Let labels grow and wrap. Keep spacing compact so a wrapped sticky bar
    // still leaves room to read and edit the page below it.
    <header className="[&_:is(a,button)]:min-h-[44px] [&_:is(a,button)]:min-w-[44px] relative md:sticky md:top-0 z-30 flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[8px] px-[16px] py-[6px] min-h-[56px] border-b border-border bg-bg">
      <div className="flex max-w-full items-center gap-[12px] lg:gap-[24px]">
        <Link className="inline-flex shrink-0 items-center justify-center" to="/" aria-label={SHELL.home(BRAND.name)}>
          <Logo withWordmark={false} className="md:hidden" />
          <Logo className="hidden md:inline-flex" />
        </Link>
        <nav className="hidden md:flex min-w-0 flex-wrap items-center gap-[4px]">
          {desktopNav().map((n) => (
            <Link
              key={n.to}
              to={n.to}
              aria-current={current === n ? "page" : undefined}
              className={cn(
                "px-[8px] lg:px-[12px] py-[6px] rounded-lg text-sm font-semibold transition",
                current === n ? "text-text bg-surface-2" : "text-muted hover:text-text"
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="ml-auto max-w-full flex flex-wrap items-center gap-[8px]">
        {/*
          On smaller screens, Funds in the navigation leads to the same action.
          Keep this shortcut for desktops so the tablet header fits on one row.
        */}
        {connected && (
          <span className="hidden lg:inline-flex">
            <Button variant="secondary" size="sm" className="header-action min-h-[44px]" onClick={() => navigate(WALLET.deposit)}>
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
            className="md:relative max-w-full"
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
              className="flex max-w-full items-center gap-[8px] px-[10px] py-[6px] rounded-xl bg-surface-2 border border-border text-sm font-semibold"
            >
              <span className="w-[20px] h-[20px] rounded-full bg-muted" />
              <span className="mono hidden sm:inline">{trunc(selectedAddresses.mainAddress)}</span>
              <RiArrowDownSLine className="w-[16px] h-[16px] text-muted" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={dismissWallet} />
                <div
                  ref={actions}
                  id={actionsId}
                  role="group"
                  aria-labelledby={walletId}
                  className="wallet-actions absolute md:right-0 mt-[8px] w-56 md:max-w-[calc(100vw-32px)] md:max-h-[min(40dvh,var(--wallet-room,40dvh))] z-20 bg-surface border border-border rounded-xl shadow-2xl overflow-y-auto"
                >
                  {/*
                    docs/UX.md 1 names the account menu's items: Settings,
                    This device, Help, Status, Legal, Disconnect. "Wallet" went
                    to Funds, which the bar already links. Help and Status do
                    not exist yet; Legal is in the mobile drawer and Settings.
                  */}
                  {more.up && <WalletScrollCue direction="up" />}
                  <MenuItem icon={<RiShieldKeyholeLine />} label={SHELL.thisDevice} onClick={() => { setMenu(false); navigate(WALLET.accounts); }} />
                  <MenuItem icon={<RiSettings3Line />} label={SHELL.settings} onClick={() => { setMenu(false); onOpenSettings(); }} />
                  <div className="border-t border-border" />
                  <MenuItem
                    icon={<RiLogoutBoxRLine />}
                    label={SHELL.disconnect}
                    onClick={() => { setMenu(false); onLogout?.(); navigate("/"); }}
                  />
                  {more.down && <WalletScrollCue direction="down" />}
                </div>
              </>
            )}
          </div>
        ) : (
          <Button size="sm" className="header-action min-h-[44px] max-w-full [overflow-wrap:anywhere]" onClick={() => onToogleConnectExtension(true)}>
            {SHELL.connect}
          </Button>
        )}
        <button className="md:hidden grid place-items-center w-[44px] h-[44px] scroll-mb-[calc(40dvh+5px)] text-muted" onClick={onOpenMobileNav} aria-label={SHELL.openMenu}>
          <RiMenuLine className="w-[20px] h-[20px]" />
        </button>
      </div>
    </header>
  );
}

// Keep the indicator out of the row height and intercept presses over the underlying action.
function WalletScrollCue({ direction }: { direction: "up" | "down" }) {
  const up = direction === "up";
  return (
    <div aria-hidden="true" className={cn("sticky z-10 h-0", up ? "top-0" : "bottom-0")}
      onMouseDown={event => event.preventDefault()}>
      <RiArrowDownSLine data-wallet-more={direction}
        className={cn("absolute right-[12px] size-[24px] text-text", up ? "top-[6px] rotate-180" : "bottom-[6px]")} />
    </div>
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
      className="flex items-center gap-[12px] w-full px-[16px] py-[12px] [overflow-wrap:anywhere] text-sm font-medium hover:bg-surface-2 transition text-left text-text focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
    >
      <span aria-hidden="true" className="grid place-items-center shrink-0 w-[24px] h-[24px] opacity-70">{icon}</span>
      {label}
    </button>
  );
}
