import BigNumber from "bignumber.js";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { TERMINAL } from "@/copy/terminal";
import type { BidRange } from "@/lib/trade/advancedSizing";
import { cn } from "@/ui";
import { figure, stepped } from "@/lib/format";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { fillLabel, fillablePrice, type BookRow } from "@/lib/trading/clickToFill";

type Figure = string | number | null | undefined;
type Row = Figure[] | { price?: Figure; amount?: Figure; qty?: Figure } | BidRange;

// The lot gives a minimum width. Without it, stepped's fallback rounds via
// a float, which can change even the integer part of a large size.
function bookSize(value: Figure, places?: number) {
  if (value == null || figure(value) === null) return UNKNOWN_FIGURE;
  const raw = typeof value === "string" ? value.trim() : value;
  const amount = new BigNumber(raw);
  const supplied = typeof raw === "string" ? raw.split(".")[1]?.length ?? 0 : amount.decimalPlaces() ?? 0;
  const minimum = places !== undefined && Number.isInteger(places) && places >= 0 && places <= 38 ? places : 0;
  return amount.toFormat(Math.max(minimum, supplied));
}

// Keep separators with the preceding digits and give long fractions
// break points in threes without adding any characters to the text.
function sizeParts(size: string) {
  const [integer, fraction] = size.split(".");
  const parts = integer.split(",").map((part, i, all) => i < all.length - 1 ? part + "," : part);
  if (fraction) {
    parts[parts.length - 1] += ".";
    parts.push(...(fraction.match(/.{1,3}/g) ?? []));
  }
  return parts;
}

// Asks start at the bottom (column-reverse), so scrolling away from the
// midpoint produces negative scrollTop values. Ignore elastic overscroll
// and the subpixel difference between scrollTop and integer heights.
function useBookOverflow(asks: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  const levels = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState("");
  useLayoutEffect(() => {
    const list = viewport.current!;
    const grid = levels.current!;
    const copy = asks ? TERMINAL.moreAsks : TERMINAL.moreBids;
    function measure() {
      const extent = list.scrollHeight - list.clientHeight;
      const above = asks ? extent + list.scrollTop : list.scrollTop;
      const below = extent - above;
      if (extent <= 0) setHint("");
      else if (above <= 0.5) setHint(copy.below);
      else if (below <= 0.5) setHint(copy.above);
      else setHint(copy.both);
    }
    measure();
    list.addEventListener("scroll", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(list);
    observer?.observe(grid);
    return () => {
      list.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [asks]);
  return { viewport, levels, hint };
}

/**
 * One side of the book, clickable.
 *
 * Each selectable row is a real `<button>`, not a div with an onClick. That buys keyboard
 * reachability, Enter and Space, and a role screen readers announce - none of
 * which a clickable div has, and all of which a trading control needs.
 *
 * A row with no usable price renders as it always did, with no button and no
 * pointer cursor, so there is nothing to press that would do nothing.
 */
export function OrderbookSide({
  rows,
  tone,
  onPick,
  quoteTicker,
  pricePlaces,
  sizePlaces,
}: {
  rows: Row[];
  tone: "up" | "down";
  onPick: (row: BookRow) => void;
  quoteTicker?: string | null;
  /** The market's tick and lot places: every price and size is shown to them. */
  pricePlaces?: number;
  sizePlaces?: number;
}) {
  const asks = tone === "down";
  const { viewport, levels, hint } = useBookOverflow(asks);
  // Keep the cue outside the scrolling levels, away from the midpoint.
  const cue = <div aria-live="polite" aria-atomic="true"
    className="text-center text-xs font-semibold text-muted bg-surface-2 py-1 empty:py-0">{hint}</div>;
  const priceClass = cn("mono", tone === "up" ? "text-up" : "text-down");
  // Keep the best prices next to the midpoint. Only the scroll origin changes
  // for asks, so the keyboard and visual order still match.
  return <>
    {asks && cue}
    <div ref={viewport}
      className={cn("max-h-[264px] overflow-y-auto",
        "md:scroll-mt-[min(40dvh,7.5rem)] max-md:scroll-mb-[calc(40dvh+1.5rem)]",
        asks ? "flex flex-col-reverse max-md:scroll-mt-6" : "md:scroll-mb-6")}
      onFocus={event => {
        // Scroll the page around the list, not a margin inside it. A single
        // price can fill the list. Never move a row under a pressed pointer.
        if (event.target.matches("button[data-book-price]:not(:active)")) {
          event.currentTarget.scrollIntoView?.({ block: "nearest" });
        }
      }}>
      <div ref={levels} className="book-levels grid shrink-0">
        {rows.map((r, i) => {
          const grid = "grid mono grid-cols-2 gap-x-2 items-center px-3 py-0.5 text-xs w-full [overflow-wrap:anywhere]";
          const size = bookSize(Array.isArray(r) ? r[1] : r.amount ?? ("qty" in r ? r.qty : undefined), sizePlaces);
          const description = `${TERMINAL.size} ${size}`;
          const sizeCell = (
            <span className="text-right mono text-muted">
              {sizeParts(size).map((part, index) => (
                <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>
              ))}
            </span>
          );
          if ("below" in r) {
            // A pointer can rest focus here without activating the order
            // shortcut on Enter. Tab and price navigation skip this group.
            return (
              <div key={i} role="group" aria-label={TERMINAL.bidsBelow(r.below, quoteTicker)}
                aria-description={description} tabIndex={-1} className={grid}>
                <span aria-hidden="true" className={priceClass}>{TERMINAL.belowPrice(r.below, quoteTicker)}</span>
                {sizeCell}
              </div>
            );
          }
          const price = Array.isArray(r) ? r[0] : r.price;
          /*
            `stepped()` is for the eye and groups thousands. The value that reaches
            the price field comes from fillablePrice instead - see clickToFill.ts,
            where getting this wrong sends "1,234.50" to the engine.
          */
          const cells = (
            <>
              <span className={priceClass}>
                {stepped(price, pricePlaces)}
              </span>
              {sizeCell}
            </>
          );
          if (fillablePrice(r) === null) {
            return (
              <div key={i} className={grid}>
                {cells}
              </div>
            );
          }
          return (
            <button
              key={i}
              type="button"
              data-book-price={tone}
              onClick={() => onPick(r)}
              aria-label={fillLabel(r, tone, quoteTicker)}
              aria-description={description}
              className={cn(grid, "min-h-[44px] text-left hover:bg-price-highlight focus:bg-price-highlight",
                hint && (asks ? "first:scroll-mt-6" : "last:scroll-mb-6"),
                "focus-visible:outline trade-focus-inset")}
            >
              {cells}
            </button>
          );
        })}
        {rows.length === 0 && <div className="text-center text-muted text-xs py-3">-</div>}
      </div>
    </div>
    {!asks && cue}
  </>;
}

