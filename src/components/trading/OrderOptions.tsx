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
        <select aria-label={O.tif} aria-describedby={tifHelp}
          value={o.tif} onChange={(e) => set({ tif: e.target.value as Options["tif"] })}
          className="min-h-[44px] max-w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-xs">
          {TIFS.map((t) => <option key={t} value={t}>{O.tifs[t]}</option>)}
        </select>
      </label>
      <p id={tifHelp} className="text-muted">{O.tifHelp[o.tif]}</p>
      <label className="flex min-h-[44px] items-center gap-2">
        <input type="checkbox" aria-describedby={o.postOnly ? postHelp : undefined}
          checked={o.postOnly} disabled={o.tif !== "gtc"} onChange={(e) => set({ postOnly: e.target.checked })} />
        <span>{O.postOnly}</span>
      </label>
      {o.postOnly && <p id={postHelp} className="text-muted">{O.postOnlyHelp}</p>}
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted">{O.expires}</span>
        <select aria-label={O.expires} aria-describedby={o.expiry !== "never" ? expiryHelp : undefined}
          value={o.expiry} disabled={o.tif !== "gtc"} onChange={(e) => set({ expiry: e.target.value as Options["expiry"] })}
          className="min-h-[44px] max-w-full bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-xs disabled:opacity-50">
          {EXPIRIES.map((x) => <option key={x} value={x}>{O.expiries[x]}</option>)}
        </select>
      </label>
      {o.expiry !== "never" && <p id={expiryHelp} className="text-muted">{O.expiresHelp}</p>}
    </div>
  );
}
