import { useLayoutEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { RiArrowUpDownLine, RiCloseLine } from "@remixicon/react";

import { HelpLink } from "@/components/common/HelpLink";
import { Header } from "./Header";
import { LockedNotice } from "@/components/account/LockedNotice";
import { ConnectionBanner } from "@/components/common/ConnectionBanner";
import { SettingsPanel } from "./SettingsPanel";
import { ConnectWallet } from "@/features/connect/ConnectWallet";
import { cn } from "@/ui";
import { DialogPanel } from "@/ui/DialogPanel";
import { currentNavItem, mobileNav, PRIMARY_NAV } from "@/lib/routes/nav";
import { LegalLinks } from "@/components/common/LegalLinks";
import { CHART_COPY } from "@/copy/chart";
import { HOME } from "@/copy/home";
import { SHELL } from "@/copy/shell";


// Start below the header. Try the space below each visible obstacle as well.
// On a short screen keep the focused control and header clear first, then
// trading controls and guidance. Never push Close below the phone navigation.
function noticeTop(notice: DOMRect, start: number, preferred: number, limit: number, avoid: (Element | null | undefined)[], gap: number) {
  const blocks = avoid.flatMap(node => {
    const rect = node?.getBoundingClientRect();
    return rect && rect.height && rect.right > notice.left && rect.left < notice.right ? [rect] : [];
  });
  const below = blocks.map(rect => Math.ceil(rect.bottom + gap)).filter(y => y >= start && y <= limit);
  let choices = [Math.max(start, Math.min(preferred, limit)), start, ...below.sort((a, b) => a - b)];
  for (const rect of blocks) {
    const clear = choices.filter(y => y >= rect.bottom + gap || y + notice.height + gap <= rect.top);
    if (clear.length) choices = clear;
  }
  // A fifth line of option help may leave only four spare pixels above
  // the phone bar. Use that strip only when it clears every obstacle.
  const top = Math.ceil(choices[0]);
  const tight = Math.floor(limit + gap - 2);
  if (tight >= start && blocks.some(r => top < r.bottom && top + notice.height > r.top) &&
      blocks.every(r => tight >= r.bottom + 2 || tight + notice.height + 2 <= r.top)) {
    return tight;
  }
  return top;
}

// Sonner measures on mount and copy changes only. At larger text sizes
// measure the rendered cards, including older, currently collapsed messages.
// offsetHeight excludes the scale applied to a collapsed card.
function measureMessages(front: Element, items: HTMLElement[]) {
  const gap = parseFloat(getComputedStyle(front).getPropertyValue("--gap") ||
    front.parentElement?.style.getPropertyValue("--gap") || "0");
  let height = 0;
  for (const item of items) {
    const live = item.offsetHeight;
    const offset = live ? height : parseFloat(item.style.getPropertyValue("--offset")) || 0;
    item.style.setProperty("--notice-offset", offset + "px");
    const content = item.querySelector<HTMLElement>("[data-content]");
    if (content) {
      if (content.scrollHeight > content.clientHeight) content.setAttribute("tabindex", "0");
      else content.removeAttribute("tabindex");
    }
    height = offset + (live || parseFloat(item.style.getPropertyValue("--initial-height")) || 0) + gap;
  }
  return Math.max(0, height - gap);
}

// The warning scrolls with the page. Sonner stays fixed, above the header
// layer but below dialogs. Never remount it when the connection changes.
function useWarningSpace() {
  const band = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const region = band.current;
    const host = document.querySelector<HTMLElement>("[data-notice-host]");
    if (!region || !host) return;
    const header = region.parentElement?.querySelector<HTMLElement>(":scope > header");
    const bar = region.parentElement?.querySelector<HTMLElement>(":scope > nav");
    const main = region.parentElement?.querySelector<HTMLElement>(":scope > main");
    let tradePointer: number | null = null;
    let closePointer: number | null = null;
    let held: HTMLElement | null = null;
    const releaseClose = () => {
      held?.removeAttribute("data-holding-close");
      held?.style.removeProperty("--held-padding");
      held = null;
      closePointer = null;
    };
    let releaseFrame = 0;
    const clear = () => {
      if (!host.hasAttribute("data-warning")) return;
      main?.style.removeProperty("--book-notice-space");
      main?.style.removeProperty("--sizing-notice-space");
      main?.style.removeProperty("--duration-notice-space");
      main?.style.removeProperty("--chart-notice-space");
      main?.style.removeProperty("--waiting-notice-space");
      main?.style.removeProperty("--recent-notice-space");
      host.style.removeProperty("--notice-top");
      host.removeAttribute("data-warning");
      host.removeAttribute("data-advanced");
      region.style.removeProperty("max-height");
      for (const panel of region.children) panel.removeAttribute("tabindex");
    };
    const first = () => host.querySelector('[data-sonner-toast][data-front="true"]');
    let items: HTMLElement[] = [];
    let panel: Element | null = null;
    const place = () => {
      const front = first();
      if (tradePointer !== null || closePointer !== null || front?.getAttribute("data-removed") === "true") return;
      const visible = Array.from(host.querySelectorAll<HTMLElement>('[data-sonner-toast][data-visible="true"][data-removed="false"]'));
      for (const item of items) if (!visible.includes(item)) sizes?.unobserve(item);
      for (const item of visible) if (!items.includes(item)) sizes?.observe(item);
      items = visible;
      // A lazy history panel can replace its spinner without changing the
      // height of the grid. Follow just that panel while notices are live.
      const selected = front && main ? main.querySelector("[data-history-panel]") : null;
      if (panel !== selected) {
        if (panel) sizes?.unobserve(panel);
        if (selected) sizes?.observe(selected);
        panel = selected;
      }
      if (!front) {
        host.style.removeProperty("--notice-face");
        return clear();
      }
      const stack = measureMessages(front, items);
      host.style.setProperty("--notice-face", front.getBoundingClientRect().height + "px");
      const heading = main?.querySelector("[data-book-heading]");
      const recovery = main?.querySelector("[data-book-recovery]");
      const trades = main?.querySelector("[data-recent-trades]");
      const waiting = main?.querySelector(".waiting-status");
      const history = main?.querySelector(".advanced-history");
      // Price and Amount have separate labels. Time in force and Expires
      // wrap their controls. Measure both kinds so a label can still be
      // tapped while a different field has focus.
      const fields = Array.from(main?.querySelectorAll("[data-side] label, [data-side] input.advanced-entry, [data-side] select") ?? []);
      const sizing = Array.from(main?.querySelectorAll("[data-order-sizing]") ?? []);
      const help = Array.from(main?.querySelectorAll<HTMLElement>("[data-order-help]") ?? []);
      const chart = main?.querySelector("[data-price-chart]");
      const chartText = Array.from(chart?.querySelectorAll("[role=status], [role=alert], [data-chart-retry]") ?? []);
      // The chart margin can push the book out of view. Keep it for the
      // lifetime of the notice instead of toggling it on every resize.
      const editing = !!chart || [heading, recovery, trades, waiting, history, panel, ...fields, ...help, ...sizing].some(node => {
        const rect = node?.getBoundingClientRect();
        return rect && rect.bottom > 0 && rect.top < window.innerHeight;
      });
      // Notices can outlast the warning during retry or order entry.
      if (!region.getBoundingClientRect().height && !editing) return clear();
      host.setAttribute("data-warning", "");
      const advanced = main?.querySelector("fieldset[data-side]");
      host.toggleAttribute("data-advanced", !!advanced);
      // At double text the strip between Try again and the phone navigation
      // can fit the notice with 8px on each side, including the focus outline.
      const gap = editing ? 8 : 16;
      const face = front.getBoundingClientRect();
      const bottom = window.innerHeight - (bar?.getBoundingClientRect().height ?? 0);
      // Keep the warning reservation independent of scroll and hover. Otherwise
      // the book entering the viewport can resize the banner and shift the book.
      const inset = 16;
      const market = main?.querySelector(".trade-actions");
      // Beside a right-hand notice the pair and its wrapped guidance
      // can be taller than the message. Reserve the taller of the two.
      const pair = advanced && market?.firstElementChild?.getBoundingClientRect();
      const beside = pair && pair.right <= face.left ? pair.height + inset : 0;
      const available = bottom - Math.max(face.height, stack, beside) - (header?.getBoundingClientRect().height ?? 0) - 2 * inset;
      // Always expose at least the first line, its padding and border.
      region.style.maxHeight = `max(1rem + 17px, ${Math.max(48, Math.floor(available))}px)`;
      for (const panel of region.children) {
        if (panel.scrollHeight > panel.clientHeight) panel.setAttribute("tabindex", "0");
        else panel.removeAttribute("tabindex");
      }
      const start = Math.max(0, region.getBoundingClientRect().bottom) + inset;
      const preferred = (header?.getBoundingClientRect().bottom ?? 0) + inset;
      const notice = DOMRect.fromRect(face);
      notice.height = Math.max(notice.height, stack);
      // In the single-column layout there may be no free strip between
      // Retry, the read status and the order fields. Leave room for the
      // expanded stack after Retry without moving the grouping controls.
      if (recovery) main?.style.setProperty("--book-notice-space", Math.ceil(notice.height + 4) + "px");
      else main?.style.removeProperty("--book-notice-space");
      // Leave a strip beneath the slider on narrow screens so moving the
      // stack past the balance does not hide the total or the fee figures.
      if (sizing.length) main?.style.setProperty("--sizing-notice-space", Math.ceil(notice.height + 4) + "px");
      else main?.style.removeProperty("--sizing-notice-space");
      // When the explanation grows taller than a touch target, leave a
      // place for the stack after it. Keep compact forms together so the
      // balance and shortcuts still fit below the options.
      if (help.some(node => node.dataset.orderHelp === "duration" && node.getBoundingClientRect().height > 44)) {
        main?.style.setProperty("--duration-notice-space", Math.ceil(notice.height + 8) + "px");
      } else main?.style.removeProperty("--duration-notice-space");
      // Leave a landing space after the chart, before the history tabs.
      // Prefer this to covering recovered candles when the plot fits.
      if (chart && advanced) main?.style.setProperty("--chart-notice-space", Math.ceil(notice.height + 8) + "px");
      else main?.style.removeProperty("--chart-notice-space");
      // On tablets there may be no vertical gap between the header and
      // book recovery. Reserve the right edge for the whole notice stack.
      if (advanced && waiting?.parentElement) {
        const overlap = waiting.parentElement.getBoundingClientRect().right - notice.left;
        main?.style.setProperty("--waiting-notice-space", Math.max(0, Math.ceil(overlap + gap)) + "px");
      } else main?.style.removeProperty("--waiting-notice-space");
      // Recent trades can remain visible when a different history tab is selected.
      if (advanced && trades) {
        const overlap = trades.getBoundingClientRect().right - notice.left;
        main?.style.setProperty("--recent-notice-space", Math.max(0, Math.ceil(overlap + gap)) + "px");
      } else main?.style.removeProperty("--recent-notice-space");
      const limit = bottom - notice.height - gap;
      const focus = document.activeElement;
      const avoid = [
        focus && focus !== document.body && !host.contains(focus) ? focus : null,
        header,
        // When only one wrapped row can stay clear, keep the selected
        // trading view readable unless the other choice has focus.
        market?.querySelector(':scope > fieldset button[aria-pressed="true"]'),
        ...Array.from(market?.querySelectorAll("select, button") ?? []),
      ];
      if (advanced && main) {
        // Read from the switch down to the chart on short phones. Once
        // the reminder scrolls past the top, prioritise the first price.
        // Errors, status, focus and the intervals take priority throughout.
        const reminder = main.querySelector(".trade-actions + .trade-actions");
        const coverage = chart?.querySelector("[data-chart-coverage]");
        const readingDraft = bottom < window.innerHeight && reminder && reminder.getBoundingClientRect().top >= 0;
        avoid.push(
          main.querySelector("h1:has(+ .trade-actions)"),
          market?.querySelector(':scope > div > [role="status"]'),
          heading?.querySelector("select"),
          recovery?.querySelector("button"),
          heading,
          ...Array.from(recovery?.querySelectorAll("p") ?? []),
          ...Array.from(main.querySelectorAll("[data-side] h2, .advanced-side")),
          ...fields,
          ...help,
          ...sizing,
          history,
          waiting,
          panel,
          ...Array.from(trades?.querySelectorAll("h2, p, button") ?? []),
          main.querySelector(`[aria-label="${CHART_COPY.interval}"]`),
          ...chartText,
          ...(readingDraft ? [reminder, coverage] : [coverage, reminder]),
          chart,
          // When the open or closed price list extends below the viewport,
          // still protect the plot if it fits beside the notice stack.
          chart?.querySelector('[role="img"]:not(.invisible)'),
        );
      }
      avoid.push(market);
      host.style.setProperty("--notice-top", noticeTop(notice, start, preferred, limit, avoid, gap) + "px");
    };
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    sizes?.observe(region);
    if (header) sizes?.observe(header);
    if (bar) sizes?.observe(bar);
    if (main) sizes?.observe(main);
    const update = () => {
      if (held && !held.isConnected) releaseClose();
      place();
    };
    const messages = new MutationObserver(update);
    messages.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-front", "data-mounted", "data-visible", "data-removed"] });
    // The chart and selected list can change without resizing
    // the grid. Ignore redraws of candles and order rows.
    if (main) messages.observe(main, { subtree: true, attributeFilter: ["data-price-chart", "data-waiting-state", "data-history-panel"] });
    const onFocus = () => {
      const focus = document.activeElement;
      if (host.contains(focus)) return;
      place();
      // Reveal keyboard focus on short phones without moving a pressed
      // action or a sticky header. Include both rows of the view switch
      // so focusing Simple cannot hide the selected Advanced label.
      const views = focus?.matches("button[aria-pressed]:focus-visible") && tradePointer === null && closePointer === null
        ? focus.closest(".trade-actions > fieldset") : null;
      if (focus && (views || header?.contains(focus)) && !focus.matches(":active") && first()) {
        const nav = bar?.getBoundingClientRect();
        const target = (views ?? focus).getBoundingClientRect();
        if (!nav?.height || target.top <= 8) return;
        const covered = items.some(item => {
          const box = item.getBoundingClientRect();
          return box.top < target.bottom && box.bottom > target.top;
        });
        if (covered || target.bottom > nav.top) window.scrollBy(0, target.top - 8);
      }
    };
    // Scroll or reconnection can change both offsets. Keep Close under the
    // original pointer until its click has run, even if another finger lifts.
    const hold = (event: PointerEvent) => {
      // A touch pan over long copy belongs to its scroll area. Otherwise
      // Sonner starts a swipe and leaves the card translated on pointercancel.
      if (event.pointerType === "touch" && event.target instanceof Element &&
          event.target.closest("[data-content][tabindex]")) {
        event.stopPropagation();
        return;
      }
      if (closePointer === null && event.target instanceof Element && event.target.closest("[data-close-button]")) {
        closePointer = event.pointerId;
        held = event.target.closest<HTMLElement>("[data-sonner-toast]");
        if (held) {
          held.style.setProperty("--held-padding", getComputedStyle(held).paddingBlockStart);
          held.setAttribute("data-holding-close", "");
        }
      }
    };
    // Do not add or collapse the reserved space under a pressed target.
    const holdTrade = (event: PointerEvent) => {
      if (tradePointer === null && event.target instanceof Element &&
          (event.target.closest("[data-side], [data-recent-trades], [data-book-recovery], .advanced-history") || main?.querySelector("[data-price-chart]"))) {
        tradePointer = event.pointerId;
      }
    };
    const release = (event: Event) => {
      if (closePointer === null && tradePointer === null) return;
      if (!("pointerId" in event) || event.pointerId === closePointer) releaseClose();
      if (!("pointerId" in event) || event.pointerId === tradePointer) tradePointer = null;
      if (closePointer !== null || tradePointer !== null) return;
      if (event.type === "pointerup") releaseFrame = requestAnimationFrame(place);
      else place();
    };
    main?.addEventListener("pointerdown", holdTrade, true);
    // Notice changes can resize both the warning above Connect wallet
    // and the phone navigation. Keep the target still through the click.
    header?.addEventListener("pointerdown", holdTrade, true);
    bar?.addEventListener("pointerdown", holdTrade, true);
    host.addEventListener("pointerdown", hold, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("blur", release);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    document.addEventListener("focusin", onFocus);
    update();
    return () => {
      releaseClose();
      sizes?.disconnect();
      messages.disconnect();
      main?.removeEventListener("pointerdown", holdTrade, true);
      header?.removeEventListener("pointerdown", holdTrade, true);
      bar?.removeEventListener("pointerdown", holdTrade, true);
      host.removeEventListener("pointerdown", hold, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("blur", release);
      if (releaseFrame) cancelAnimationFrame(releaseFrame);
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("focusin", onFocus);
      clear();
    };
  }, []);
  return band;
}

function PhoneNavigation() {
  const current = currentNavItem(useLocation().pathname);
  const bar = useRef<HTMLElement>(null);
  const links = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useLayoutEffect(() => {
    const nav = bar.current!;
    const grid = links.current!;
    const measure = () => setScrolls(nav.clientHeight > 0 && nav.scrollHeight > nav.clientHeight + 1);
    // The notice reservation changes the bar height. Enlarged text and
    // wrapping change the link grid even if the bar has reached its cap.
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sizes?.observe(nav);
    sizes?.observe(grid);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      sizes?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <nav ref={bar} aria-label={HOME.mainPages} className="sticky bottom-0 z-20 focus-within:z-[31] max-h-[40dvh] overflow-y-auto flex items-start border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
      <div ref={links} className="phone-links grid flex-1 min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))]">
        {PRIMARY_NAV.map(item => (
          <Link key={item.to} to={item.to} aria-current={current === item ? "page" : undefined}
            className={cn("trade-focus-inset flex min-h-[48px] items-center justify-center px-[4px] py-[4px] text-center text-sm font-semibold border-b-2",
              current === item ? "bg-surface-2 text-text border-accent" : "text-muted border-transparent")}>
            {item.label}
          </Link>
        ))}
      </div>
      {scrolls && (
        <div data-nav-scroll-cue aria-hidden="true"
          className="sticky top-0 flex shrink-0 w-[76px] flex-col items-center gap-[4px] border-l border-border py-[4px] text-[clamp(14px,0.75rem,16px)] leading-tight text-muted">
          {current && <span className="font-semibold text-text">{current.label}</span>}
          <RiArrowUpDownLine className="w-[24px] h-[24px]" />
          {SHELL.scrollPages}
        </div>
      )}
    </nav>
  );
}

export function AppShell() {
  const current = currentNavItem(useLocation().pathname);
  const warnings = useWarningSpace();
  const [settings, setSettings] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex flex-col min-h-screen">
      <div ref={warnings} className="flex flex-col [&>*]:overflow-y-auto [&>[role=alert]]:px-[16px] [&>[role=alert]]:py-[8px] [overflow-wrap:anywhere]"><ConnectionBanner /></div>
      <Header onOpenSettings={() => setSettings(true)} onOpenMobileNav={() => setDrawerOpen(true)} />
      <LockedNotice />
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2">
        <LegalLinks />
        <HelpLink />
      </footer>

      <PhoneNavigation />

      {/* global overlays */}
      <ConnectWallet />
      <SettingsPanel open={settings} onClose={() => setSettings(false)} />

      {/* mobile nav drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <DialogPanel label={HOME.mainPages} onClose={() => setDrawerOpen(false)}
            className="absolute right-0 top-0 h-full w-72 max-w-full overflow-y-auto [overflow-wrap:anywhere] bg-surface border-l border-border p-[16px] flex flex-col gap-[4px]"
          >
            <div className="flex justify-end">
              <button autoFocus onClick={() => setDrawerOpen(false)} className="min-w-[44px] min-h-[44px] grid place-items-center text-muted" aria-label={SHELL.closeMenu}>
                <RiCloseLine className="w-[20px] h-[20px]" />
              </button>
            </div>
            {mobileNav().map((n) => (
              <Link
                key={n.to}
                to={n.to}
                aria-current={current === n ? "page" : undefined}
                onClick={() => setDrawerOpen(false)}
                className={cn(
                  "px-[12px] py-[12px] shrink-0 rounded-lg text-sm font-semibold",
                  current === n ? "bg-surface-2 text-text" : "text-muted"
                )}
              >
                {n.label}
              </Link>
            ))}
            {/* Pushed to the bottom of the drawer: present, and not competing
                with the navigation above it. See LegalLinks for why these are
                in the overlays rather than a footer. */}
            <LegalLinks className="mt-auto px-3 pt-4 border-t border-border" />
          </DialogPanel>
        </div>
      )}
    </div>
  );
}
