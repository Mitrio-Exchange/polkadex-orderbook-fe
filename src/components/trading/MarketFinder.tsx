import { useRef, useState } from "react";
import { RiSearchLine, RiStarFill, RiStarLine } from "@remixicon/react";
import { MARKET_SWITCH as M } from "@/copy/marketSwitch";
import { favouriteLabel } from "@/lib/markets/favourites";
import type { MarketOptions } from "@/lib/trading/marketOptions";

export function MarketFinder({ switcher, choose, toggle }: {
  switcher: MarketOptions; choose: (id: string) => void; toggle: (id: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [favourites, setFavourites] = useState(false);
  const needle = query.trim().toLowerCase();
  const matches = switcher.options.filter(option =>
    (!favourites || option.favourite) && [option.label, ...option.names].some(s => s.toLowerCase().includes(needle)));
  return <div onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => {
    if (e.key === "Escape" && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <button ref={trigger} type="button" aria-label={M.find} title={M.find} aria-expanded={open}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-1 text-muted hover:text-text trade-focus" onClick={() => setOpen(!open)}>
      <RiSearchLine size={18} />
    </button>
    {open && <fieldset aria-label={M.find} className="absolute z-20 left-0 top-full grid gap-2 p-3 rounded-lg border border-border bg-surface shadow-lg w-64 max-w-[90vw] text-sm">
      <input type="search" aria-label={M.search} placeholder={M.search} autoFocus value={query}
        className="min-h-[44px] min-w-0 px-2 py-1 rounded border border-border bg-surface-2" onChange={e => setQuery(e.target.value)} />
      <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={favourites}
        onChange={e => setFavourites(e.target.checked)} />{M.favourites}</label>
      <div className="max-h-60 overflow-auto">
        {matches.map(o => <div key={o.value} className="flex items-center gap-2">
          <button type="button" className="min-h-[44px] flex-1 text-left py-1 break-all" onClick={() => { setOpen(false); choose(o.value); }}>{o.label}</button>
          <button type="button" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-1 text-muted hover:text-text trade-focus-inset" aria-pressed={o.favourite} aria-label={favouriteLabel(o.favourite, o.label)}
            onClick={() => toggle(o.value)}>{o.favourite ? <RiStarFill size={16} /> : <RiStarLine size={16} />}</button>
        </div>)}
        {matches.length === 0 && <p role="status">{switcher.note === M.none ? M.noMatch : switcher.note ?? M.noMatch}</p>}
      </div>
    </fieldset>}
  </div>;
}
