import { cn } from "@/ui";
import { stepped } from "@/lib/format";
import { fillLabel, fillablePrice, type BookRow } from "@/lib/trading/clickToFill";

/**
 * One side of the book, clickable.
 *
 * EACH ROW IS A REAL `<button>`, not a div with an onClick. That buys keyboard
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
  rows: any[];
  tone: "up" | "down";
  onPick: (row: BookRow) => void;
  quoteTicker?: string | null;
  /** The market's tick and lot places: every price and size is shown to them. */
  pricePlaces?: number;
  sizePlaces?: number;
}) {
  // Keep the best prices next to the midpoint. Only the scroll origin changes
  // for asks, so the keyboard and visual order still match.
  return (
    <div className={cn("max-h-[264px] overflow-y-auto", tone === "down" && "flex flex-col-reverse")}>
      <div className="grid shrink-0">
        {rows.map((r, i) => {
          const price = Array.isArray(r) ? r[0] : r.price;
          const size = Array.isArray(r) ? r[1] : r.amount ?? r.qty;
          /*
            `stepped()` is for the eye and groups thousands. The value that reaches
            the price field comes from fillablePrice instead - see clickToFill.ts,
            where getting this wrong sends "1,234.50" to the engine.
          */
          const cells = (
            <>
              <span className={cn("mono", tone === "up" ? "text-up" : "text-down")}>
                {stepped(price, pricePlaces)}
              </span>
              <span className="text-right mono text-muted">{stepped(size, sizePlaces)}</span>
            </>
          );
          const grid = "grid grid-cols-2 gap-x-2 items-center px-3 py-0.5 text-xs w-full [overflow-wrap:anywhere]";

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
              className={cn(grid, "min-h-[44px] text-left hover:bg-price-highlight focus:bg-price-highlight",
                "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-2")}
            >
              {cells}
            </button>
          );
        })}
        {rows.length === 0 && <div className="text-center text-muted text-xs py-3">-</div>}
      </div>
    </div>
  );
}

