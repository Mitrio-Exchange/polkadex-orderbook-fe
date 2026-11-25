import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { EXPIRIES, TIFS, settleOptions, type OrderOptions as Options } from "@/lib/trade/orderOptions";

/**
 * An Advanced limit order's options (venue api.md section 5.1). Maker only and an expiry are offered
 * only with good until cancelled, the one time in force that rests; choosing another clears both.
 */
export function OrderOptions({ value, onChange }: { value: Partial<Options>; onChange: (next: Options) => void }) {
  const o = settleOptions(value);
  const set = (change: Partial<Options>) => onChange(settleOptions({ ...o, ...change }));
  return (
    <div className="flex flex-col gap-2 text-xs">
      <label className="flex items-center justify-between gap-2">
        <span className="text-muted">{O.tif}</span>
        <select aria-label={O.tif} value={o.tif} onChange={(e) => set({ tif: e.target.value as Options["tif"] })}
          className="bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-xs">
          {TIFS.map((t) => <option key={t} value={t}>{O.tifs[t]}</option>)}
        </select>
      </label>
      <p className="text-muted">{O.tifHelp[o.tif]}</p>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={o.postOnly} disabled={o.tif !== "gtc"} onChange={(e) => set({ postOnly: e.target.checked })} />
        <span>{O.makerOnly}</span>
      </label>
      {o.postOnly && <p className="text-muted">{O.makerOnlyHelp}</p>}
      <label className="flex items-center justify-between gap-2">
        <span className="text-muted">{O.expires}</span>
        <select aria-label={O.expires} value={o.expiry} disabled={o.tif !== "gtc"} onChange={(e) => set({ expiry: e.target.value as Options["expiry"] })}
          className="bg-surface-2 border border-border rounded-lg px-2 py-1.5 text-xs disabled:opacity-50">
          {EXPIRIES.map((x) => <option key={x} value={x}>{O.expiries[x]}</option>)}
        </select>
      </label>
      {o.expiry !== "never" && <p className="text-muted">{O.expiresHelp}</p>}
    </div>
  );
}
