import { useEffect, useId, useRef, useState } from "react";
import type { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { deviceAmountText } from "@/lib/account/deviceScope";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { venueConfig } from "@/config/venue";
import { encodeDepositRecovery, type DepositRecoveryFile as PublicFile } from "@/lib/wallet/depositRecoveryFile";
import { downloadDepositFile, readDepositFile } from "@/lib/wallet/depositRecoveryIO";
import { Button } from "@/ui";

// Native errors can include file names and wallet-specific lock keys.
const previewErrors = [T.fileInvalid, T.fileTooLarge, T.fileNetwork, T.fileWallet, T.fileChanged];
const restoreErrors = [...previewErrors, T.noLocks, T.otherTab, T.blocked, T.readFailed];
function fileError(error: unknown, allowed: readonly string[], fallback: string) {
  if (!(error instanceof Error)) return fallback;
  return allowed.find(message => message === error.message) ?? fallback;
}

export function DepositFileDetails({ assetId, units }: { assetId: string; units: string }) {
  return <div className="text-xs text-muted">
    <p>{T.fileDisplay}</p>
    <details className="mt-2"><summary className="cursor-pointer min-h-[44px] py-3">{T.details}</summary>
      <dl className="break-all"><dt>{T.fileAsset}</dt><dd>{assetId}</dd>
        <dt>{T.fileUnits}</dt><dd>{deviceAmountText(BigInt(units), 0)}</dd></dl>
    </details>
  </div>;
}

export function DepositRecoveryFile({ recovery: r, onReviewChange, disabled = false }: {
  recovery: ReturnType<typeof useDepositRecovery>; onReviewChange?: (pending: boolean) => void; disabled?: boolean;
}) {
  const id = useId();
  const disclosure = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const saving = useRef<number | null>(null);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<{ text: string; file: PublicFile } | null>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  const [problem, setProblem] = useState<{ message: string; trigger?: HTMLElement } | null>(null);
  const error = problem?.message;
  const setError = (message: string, trigger?: HTMLElement) => setProblem(message ? { message, trigger } : null);
  useEffect(() => {
    // A pending save disables the button, so the browser can drop focus on the body.
    if (problem?.trigger && (document.activeElement === problem.trigger || document.activeElement === document.body)) {
      warning.current?.focus();
    }
  }, [problem]);
  const [downloaded, setDownloaded] = useState(false);
  const [importing, setImporting] = useState(false);
  const blocked = disabled || r.loading || r.failed || r.busy || !!r.attempt;
  const liveBlocked = useRef(blocked); liveBlocked.current = blocked;
  // Reset feedback when the public file changes, even if the transfer hash
  // stays the same. A status or search cursor update leaves the file intact.
  const saved = r.attempt;
  useEffect(() => {
    generation.current++; setPreview(null); setError(""); setReading(false); setDownloaded(false); setImporting(false);
    return () => { generation.current++; };
  }, [r.main, saved?.hash, saved?.main, saved?.beforeBlock, saved?.beforeHash, saved?.assetId,
    saved?.units, saved?.decimals, saved?.ticker, saved?.createdAt]);
  useEffect(() => { onReviewChange?.(reading || !!preview); }, [reading, preview, onReviewChange]);
  useEffect(() => () => { onReviewChange?.(false); }, [onReviewChange]);
  const choose = async (file: File | undefined) => {
    if (blocked || saving.current !== null) return;
    const ticket = ++generation.current;
    setPreview(null); setError(""); setReading(!!file);
    if (!file) return;
    let allowed: readonly string[] = [T.fileTooLarge];
    try {
      const text = await readDepositFile(file);
      if (generation.current !== ticket || liveBlocked.current) return;
      allowed = previewErrors;
      setPreview({ text, file: r.previewFile(text) });
    } catch (e) {
      if (generation.current === ticket) setError(fileError(e, allowed, T.fileReadFailed));
    } finally { if (generation.current === ticket) setReading(false); }
  };
  const useFile = async (trigger: HTMLElement) => {
    if (!preview || blocked || reading || saving.current !== null) return;
    const ticket = ++generation.current; saving.current = ticket; setImporting(true); setError("");
    try {
      await r.restore(preview.text);
      if (generation.current === ticket) setPreview(null);
    } catch (e) {
      if (generation.current === ticket) setError(fileError(e, restoreErrors, T.fileStoreFailed), trigger);
    } finally {
      if (saving.current === ticket) saving.current = null;
      if (generation.current === ticket) setImporting(false);
    }
  };
  if (!r.main) return null;
  if (r.attempt) return <div className="border-t border-border pt-3 flex flex-col gap-3 text-sm">
    <h3 className="font-semibold">{T.fileTitle}</h3>
    <p id={`${id}-help`} className="text-xs text-muted">{T.fileHelp}</p>
    <p id={`${id}-public`} className="text-xs text-muted">{T.filePublic}</p>
    <Button variant="secondary"
      aria-describedby={`${id}-help ${id}-public${downloaded || error ? ` ${id}-feedback` : ""}`}
      onClick={event => {
        const trigger = event.currentTarget;
        setDownloaded(false); setError("");
        try {
          const attempt = r.attempt;
          if (!attempt || !venueConfig.ok) return setError(T.filePrepareFailed, trigger);
          const current = r.exportFile(attempt.hash);
          // Compare public details only. Search progress can change during export.
          if (current !== encodeDepositRecovery(attempt, venueConfig.config)) return setError(T.filePrepareFailed, trigger);
          if (downloadDepositFile(current) === "requested") setDownloaded(true);
          else setError(T.fileDownloadFailed, trigger);
        } catch {
          setError(T.filePrepareFailed, trigger);
        }
      }}>{T.fileSave}</Button>
    {downloaded && <p id={`${id}-feedback`} role="status">{T.fileDownload}</p>}
    {error && <p ref={warning} tabIndex={-1} id={`${id}-feedback`} role="alert">{error}</p>}
  </div>;
  const invalid = !!error && !preview;
  const errorLink = error ? ` ${id}-error` : "";
  return <details className="border-b border-border pb-3 text-sm [overflow-wrap:anywhere]">
    <summary ref={disclosure} className="cursor-pointer min-h-[44px] py-3">{T.fileTitle}</summary>
    <div className="flex flex-col gap-3 mt-3">
      <p id={`${id}-open`}>{T.fileOpenHelp}</p>
      <p id={`${id}-public`} className="text-xs text-muted">{T.filePublic}</p>
      <label htmlFor={id}>{T.fileChoose}</label>
      <input ref={picker} id={id} className="min-h-[44px] max-w-full file:min-h-[44px]"
        aria-invalid={invalid} aria-describedby={`${id}-open ${id}-public${invalid ? errorLink : ""}`}
        type="file" accept=".json,application/json" disabled={blocked || importing}
        onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void choose(file); }} />
      {reading && <p role="status">{T.fileReading}</p>}
      {preview && <>
        <p>{P.summary(unitsText(BigInt(preview.file.units), preview.file.decimals), preview.file.ticker)}</p>
        <DepositFileDetails {...preview.file} />
        <dl className="text-xs break-all"><dt>{T.wallet}</dt><dd>{preview.file.main}</dd>
          <dt>{P.reference}</dt><dd>{preview.file.hash}</dd></dl>
        <p id={`${id}-review`}>{T.fileReview}</p>
        <p id={`${id}-blocks`}>{T.fileBlocks}</p>
        <Button className="min-h-[44px]" aria-describedby={`${id}-review ${id}-blocks${errorLink}`}
          disabled={blocked || reading || importing} onClick={event => { void useFile(event.currentTarget); }}>{importing ? T.fileSaving : T.fileUse}</Button>
      </>}
      {(preview || reading) && <Button variant="secondary" className="min-h-[44px]" disabled={r.busy || importing} onClick={() => {
        generation.current++; setPreview(null); setError(""); setReading(false);
        if (picker.current?.disabled) disclosure.current?.focus();
        else picker.current?.focus();
      }}>{T.fileCancel}</Button>}
      {error && <p ref={warning} tabIndex={-1} id={`${id}-error`} role="alert">{error}</p>}
    </div>
  </details>;
}
