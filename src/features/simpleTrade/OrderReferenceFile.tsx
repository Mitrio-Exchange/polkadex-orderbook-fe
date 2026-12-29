import { useId, useLayoutEffect, useRef, useState } from "react";
import FileSaver from "file-saver";
import { WAITING_TRADES } from "@/copy/waitingTrades";
import { historyHeight } from "@/lib/account/removalHistory";
import { Button } from "@/ui";
import type { VenueConfig } from "@/venue/config";

const T = WAITING_TRADES.reference;
const FORMAT = "orderbook-followed-order-v1";
const MAX_BYTES = 4096;
export type OrderScope = Pick<VenueConfig, "genesisHash" | "pallet" | "venueId"> & { account: string; market: string };

// A file selects a number for the existing lookup. Never accept a result or a stop request.
function orderId(text: string, scope: OrderScope): string | null {
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object") return null;
  const file = value as Record<string, unknown>;
  if (Object.keys(file).length !== 7 || file.format !== FORMAT ||
      file.account !== scope.account || file.market !== scope.market ||
      file.genesisHash !== scope.genesisHash || file.pallet !== scope.pallet || file.venueId !== scope.venueId) return null;
  return historyHeight(file.orderId) && file.orderId !== "0" ? file.orderId : null;
}

export function OrderReferenceFile({ scope, followed, onFollow }: {
  scope: OrderScope; followed: string; onFollow: (id: string) => void;
}) {
  const summary = useRef<HTMLElement>(null);
  const generation = useRef(0);
  const [preview, setPreview] = useState("");
  const [saveError, setSaveError] = useState("");
  const [readError, setReadError] = useState("");
  const [reading, setReading] = useState(false);
  const prefix = useId();
  const privacyId = prefix + "-privacy";
  const saveErrorId = prefix + "-save";
  const readErrorId = prefix + "-read";
  const effectId = prefix + "-effect";
  const replaceId = prefix + "-replace";
  const replacing = followed && followed !== preview;

  function clearSelection() {
    generation.current++;
    setPreview(""); setReadError(""); setReading(false);
  }

  function clear() {
    clearSelection();
    setSaveError("");
  }

  // A scope change remounts the panel. A follow or forget in this same panel
  // must also discard any pending choice, even if its file read finishes later.
  useLayoutEffect(() => {
    clear();
    return () => { generation.current++; };
  }, [followed]);

  function save() {
    setSaveError("");
    const { genesisHash, pallet, venueId, account, market } = scope;
    const file = { format: FORMAT, genesisHash, pallet, venueId, account, market, orderId: followed };
    try {
      FileSaver.saveAs(new Blob([JSON.stringify(file)], { type: "application/json" }), "orderbook-order.json");
    } catch { setSaveError(T.saveFailed); }
  }

  async function choose(file?: File) {
    clearSelection();
    const ticket = generation.current;
    if (!file) return;
    if (file.size > MAX_BYTES) { setReadError(T.invalid); return; }
    setReading(true);
    try {
      const text = await file.text();
      if (ticket !== generation.current) return;
      const id = orderId(text, scope);
      if (id) setPreview(id);
      else setReadError(T.invalid);
    } catch {
      if (ticket === generation.current) setReadError(T.invalid);
    } finally {
      if (ticket === generation.current) setReading(false);
    }
  }

  return <details onToggle={event => { if (!event.currentTarget.open) clear(); }}
    className="saved-order-actions min-w-0 [overflow-wrap:anywhere]">
    <summary ref={summary} className="min-h-[44px] py-3 cursor-pointer text-text underline font-semibold">{T.title}</summary>
    <div className="flex flex-col items-start gap-2">
      <p>{T.help}</p>
      <p id={privacyId}>{T.privacy}</p>
      {followed && <Button type="button" variant="secondary" size="sm" onClick={save}
        aria-describedby={saveError ? `${privacyId} ${saveErrorId}` : privacyId}>{T.save}</Button>}
      {saveError && <p id={saveErrorId} role="alert">{saveError}</p>}
      <label className="flex flex-col gap-1 w-full">{T.open}
        <input type="file" aria-describedby={readError ? readErrorId : undefined}
          accept=".json,application/json" className="min-h-[44px] w-full" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void choose(file);
          }} />
      </label>
      {reading && <p role="status">{T.reading}</p>}
      {readError && <p id={readErrorId} role="alert">{readError}</p>}
      {preview && <>
        <p id={effectId}>{T.effect}</p>
        {replacing && <p id={replaceId}>{T.replace(followed)}</p>}
        <Button type="button" size="sm" aria-describedby={replacing ? `${effectId} ${replaceId}` : effectId}
          className="max-w-full" onClick={() => {
            setPreview("");
            onFollow(preview);
            summary.current?.focus();
          }}>{T.apply(preview)}</Button>
      </>}
    </div>
  </details>;
}
