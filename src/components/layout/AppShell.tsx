import { useLayoutEffect, useRef, useState } from "react";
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


// The warning scrolls with the page. Sonner stays fixed, above the header
// layer but below dialogs. Never remount it when the connection changes.
function useWarningSpace() {
  const band = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const region = band.current;
    const host = document.querySelector<HTMLElement>("[data-notice-host]");
    if (!region || !host) return;
    const header = region.parentElement?.querySelector(":scope > header");
    const bar = region.parentElement?.querySelector(":scope > nav");
    const clear = () => {
      if (!host.hasAttribute("data-warning")) return;
      host.style.removeProperty("--notice-top");
      host.removeAttribute("data-warning");
      region.style.removeProperty("max-height");
      for (const panel of region.children) panel.removeAttribute("tabindex");
    };
    const first = () => host.querySelector('[data-sonner-toast][data-front="true"]');
    const place = () => {
      const front = first();
      if (!front || !region.getBoundingClientRect().height) return clear();
      host.setAttribute("data-warning", "");
      const gap = 16;
      const notice = front.getBoundingClientRect();
      const bottom = window.innerHeight - (bar?.getBoundingClientRect().height ?? 0);
      const limit = bottom - notice.height - gap;
      // On short screens keep the entire warning reachable by keyboard and
      // touch without pushing the current notice below the phone navigation.
      const available = limit - (header?.getBoundingClientRect().height ?? 0) - gap;
      region.style.maxHeight = Math.max(48, Math.floor(available)) + "px";
      for (const panel of region.children) {
        if (panel.scrollHeight > panel.clientHeight) panel.setAttribute("tabindex", "0");
        else panel.removeAttribute("tabindex");
      }
      const start = Math.max(0, region.getBoundingClientRect().bottom) + gap;
      const preferred = (header?.getBoundingClientRect().bottom ?? 0) + gap;
      let top = Math.max(start, Math.min(preferred, limit));
      // Trade's first action row holds the market selector and view buttons.
      // A notice must not make the first click wait for its timeout.
      const market = region.parentElement?.querySelector("main .trade-actions");
      const belowMarket = (market?.getBoundingClientRect().bottom ?? 0) + gap;
      if (belowMarket <= limit) top = Math.max(top, belowMarket);
      const focus = document.activeElement;
      if (focus && focus !== document.body && !host.contains(focus)) {
        const control = focus.getBoundingClientRect();
        if (control.right > notice.left - gap && control.bottom > top - gap &&
            control.top < top + notice.height + gap) {
          if (control.bottom + gap <= limit) top = control.bottom + gap;
          else if (control.top - notice.height - gap >= start) top = control.top - notice.height - gap;
        }
      }
      host.style.setProperty("--notice-top", Math.ceil(top) + "px");
    };
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    sizes?.observe(region);
    if (header) sizes?.observe(header);
    if (bar) sizes?.observe(bar);
    let current: Element | null = null;
    const update = () => {
      const next = first();
      if (next !== current) {
        if (current) sizes?.unobserve(current);
        if (next) sizes?.observe(next);
        current = next;
      }
      place();
    };
    const messages = new MutationObserver(update);
    messages.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-front"] });
    const onFocus = () => {
      if (!host.contains(document.activeElement)) place();
    };
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    document.addEventListener("focusin", onFocus);
    update();
    return () => {
      sizes?.disconnect();
      messages.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("focusin", onFocus);
      clear();
    };
  }, []);
  return band;
}

export function AppShell() {
  const warnings = useWarningSpace();
  const [settings, setSettings] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex flex-col min-h-screen">
      <div ref={warnings} className="flex flex-col [&>*]:overflow-y-auto"><ConnectionBanner /></div>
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
