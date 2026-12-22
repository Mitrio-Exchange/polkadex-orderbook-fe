import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import FileSaver from "file-saver";
import type { Market } from "@orderbook/core/utils/orderbookService/types";
import { TRADE_VIEW } from "@/copy/tradeView";
import { useWalletMarketHref } from "@/lib/routes/useWalletMarketHref";
import type { SimpleDraft } from "@/lib/trade/draft";
import { makeWalletDraftFile, MAX_DRAFT_FILE_BYTES, readWalletDraftFile, type DraftVenue } from "@/lib/trade/walletDraftFile";
import { Button } from "@/ui";

const T = TRADE_VIEW.file;

export function WalletDraftFile({ venue, market, draft, onApply }: {
  venue: DraftVenue; market: Pick<Market, "id" | "baseAsset" | "quoteAsset">;
  draft: SimpleDraft; onApply: (draft: SimpleDraft) => void;
}) {
  const href = useWalletMarketHref(market.id);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const previewId = useId();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const followApply = useRef(false);
  useLayoutEffect(() => {
    if (status === T.applied && followApply.current) statusRef.current?.focus();
    followApply.current = false;
  }, [status]);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  const preview = text === null ? null : readWalletDraftFile(text, venue, market);
  const problem = error || (preview && preview.kind !== "ready" ? T[preview.kind] : "");

  function save() {
    setError(""); setStatus("");
    const file = makeWalletDraftFile(venue, market, draft);
    if (!file) { setError(T.amountNeeded); return; }
    try {
      FileSaver.saveAs(new Blob([JSON.stringify(file)], { type: "application/json" }), "orderbook-draft.json");
    } catch { setError(T.saveFailed); }
  }

  async function choose(file?: File) {
    const ticket = ++generation.current;
    setText(null); setError(""); setStatus("");
    if (!file) return;
    if (file.size > MAX_DRAFT_FILE_BYTES) { setError(T.invalid); return; }
    setStatus(T.reading);
    try {
      const contents = await file.text();
      if (ticket === generation.current) { setText(contents); setStatus(""); }
    } catch {
      if (ticket === generation.current) { setError(T.invalid); setStatus(""); }
    }
  }

  return <details className="mt-2 text-sm">
    <summary className="cursor-pointer min-h-[44px] py-3 text-accent-2 font-semibold">{T.title}</summary>
    <div className="mt-2 flex flex-col items-start gap-2">
      <p>{T.help}</p>
      <p>{T.privacy}</p>
      <a className="flex items-center min-h-[44px] underline" target="_blank" rel="noopener noreferrer" href={href}>
        {T.marketLink(market.baseAsset.ticker, market.quoteAsset.ticker)}
      </a>
      <Button size="sm" variant="secondary" className="min-h-[44px]" onClick={save}>{T.save}</Button>
      <label className="w-full min-w-0 flex flex-col gap-1">{T.open}
        <input type="file" accept=".json,application/json" className="w-full min-w-0 max-w-full min-h-[44px] file:min-h-[44px]" onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          void choose(file);
        }} />
      </label>
      {problem && <p role="alert">{problem}</p>}
      {status && <p role="status" tabIndex={-1} ref={statusRef}>{status}</p>}
      {preview?.kind === "ready" && <>
        <p id={previewId} className="break-all">{preview.draft.side === "sell"
          ? T.sell(preview.draft.typed, market.baseAsset.ticker)
          : T.buy(preview.draft.typed, market.quoteAsset.ticker, market.baseAsset.ticker)}</p>
        <Button size="sm" className="min-h-[44px]" aria-describedby={previewId} onClick={event => {
          followApply.current = event.detail === 0 && document.activeElement === event.currentTarget;
          onApply(preview.draft); setText(null); setError(""); setStatus(T.applied);
        }}>{T.apply}</Button>
      </>}
    </div>
  </details>;
}
