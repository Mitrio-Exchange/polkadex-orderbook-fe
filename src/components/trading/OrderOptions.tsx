import { useId } from "react";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { EXPIRIES, TIFS, settleOptions, type OrderOptions as Options } from "@/lib/trade/orderOptions";

/**
 * An Advanced limit order's options (venue api.md section 5.1). Post only and an expiry are offered
 * only with good until cancelled, the one time in force that rests; choosing another clears both.
 */
export function OrderOptions({ value, onChange }: { value: Partial<Options>; onChange: (next: Options) => void }) {
  const tifHelp = useId();
  const postHelp = useId();
  const expiryHelp = useId();
  const o = settleOptions(value);
  const set = (change: Partial<Options>) => onChange(settleOptions({ ...o, ...change }));
  return (
    <div className="flex flex-col gap-2 text-xs">
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted">{O.tif}</span>
        {/* The closed native select cannot wrap. Let its selected text size the same hit area. */}
        <span className="duration-choice relative inline-flex min-h-[46px] w-48 max-w-full items-center justify-between rounded-lg border border-muted bg-surface-2 text-text focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current">
          <span aria-hidden="true" className="min-w-0 whitespace-normal break-words">{O.tifs[o.tif]}</span>
          <span aria-hidden="true" className="duration-indicator shrink-0 rotate-45 border-b-2 border-r-2 border-current" />
          <select aria-label={O.tif} aria-describedby={tifHelp}
            value={o.tif} onChange={(e) => set({ tif: e.target.value as Options["tif"] })}
            className="absolute inset-0 h-full w-full min-w-0 cursor-pointer scroll-my-1 text-xs opacity-0 [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]">
            {TIFS.map((t) => <option key={t} value={t} className="bg-surface-2 text-text">{O.tifs[t]}</option>)}
          </select>
        </span>
      </label>
      <p id={tifHelp} data-order-help="duration" className="text-muted max-lg:mb-[var(--duration-notice-space,0px)]">{O.tifHelp[o.tif]}</p>
      <label className="flex min-h-[44px] items-center gap-2">
        <input type="checkbox" className="max-md:scroll-mb-[calc(40dvh+1.5rem)]" aria-describedby={o.postOnly ? postHelp : undefined}
          checked={o.postOnly} disabled={o.tif !== "gtc"} onChange={(e) => set({ postOnly: e.target.checked })} />
        <span>{O.postOnly}</span>
      </label>
      {o.postOnly && <p id={postHelp} data-order-help="post" className="text-muted">{O.postOnlyHelp}</p>}
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted">{O.expires}</span>
        <select aria-label={O.expires} aria-describedby={o.expiry !== "never" ? expiryHelp : undefined}
          value={o.expiry} disabled={o.tif !== "gtc"} onChange={(e) => set({ expiry: e.target.value as Options["expiry"] })}
          className="advanced-entry min-h-[44px] max-w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-xs text-text disabled:opacity-50 [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]">
          {EXPIRIES.map((x) => <option key={x} value={x} className="bg-surface-2 text-text">{O.expiries[x]}</option>)}
        </select>
      </label>
      {o.expiry !== "never" && <p id={expiryHelp} data-order-help="expiry" className="text-muted">{O.expiresHelp}</p>}
    </div>
  );
}
