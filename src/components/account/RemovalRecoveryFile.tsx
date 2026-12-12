import { useEffect, useId, useRef, useState } from "react";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { venueConfig } from "@/config/venue";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { assertRecoveryContext, encodeRemovalRecovery, parseRemovalRecovery, type RemovalRecoveryFile as RequestFile } from "@/lib/account/removalRecoveryFile";
import { downloadRemovalFile, readRemovalFile } from "@/lib/account/removalRecoveryIO";
import { describeRemovalFileError } from "@/lib/account/deviceRemoval";
import { VenueError } from "@/venue/errors";
import { Button, Card } from "@/ui";

export function RemovalRecoveryFile({ main, recovery: r }: { main: string; recovery: ReturnType<typeof useDeviceRemovalRecovery> }) {
  const id = useId();
  const generation = useRef(0);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<{ text: string; file: RequestFile } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const warning = useRef<HTMLParagraphElement>(null);
  const [problem, setProblem] = useState<{ message: string; focus: boolean } | null>(null);
  const setError = (message: string | null, focus = false) => setProblem(message ? { message, focus } : null);
  const [downloaded, setDownloaded] = useState(false);
  const error = problem?.message;
  const invalid = !!error && !preview && !r.attempt;
  const help = `${id}-help ${id}-public`;
  const errorLink = error ? ` ${id}-error` : "";
  useEffect(() => {
    if (problem?.focus) warning.current?.focus();
  }, [problem]);
  useEffect(() => () => { generation.current++; }, [main]);
  useEffect(() => {
    if (r.attempt) { generation.current++; setPreview(null); setReading(false); }
    setProblem(null);
    setDownloaded(false);
  }, [r.attempt?.hash]);
  const blocked = r.loading || r.failed || r.busy || !!r.attempt;
  const choose = async (file: File | undefined) => {
    const ticket = ++generation.current;
    setPreview(null); setError(null); setDownloaded(false);
    if (!file) { setReading(false); return; }
    setReading(true);
    try {
      const text = await readRemovalFile(file);
      const parsed = parseRemovalRecovery(text);
      if (!venueConfig.ok) throw new VenueError({ kind: "invalid", message: T.fileNetwork });
      assertRecoveryContext(parsed, main, venueConfig.config);
      if (generation.current === ticket) setPreview({ text, file: parsed });
    } catch (e) {
      if (generation.current === ticket) setError(describeRemovalFileError(e, "read"));
    } finally { if (generation.current === ticket) setReading(false); }
  };
  const useFile = async (trigger: HTMLButtonElement) => {
    if (!preview || blocked || reading) return;
    const ticket = ++generation.current; setError(null);
    try { await r.restore(preview.text); if (generation.current === ticket) setPreview(null); }
    catch (e) {
      if (generation.current !== ticket) return;
      const focus = document.activeElement === trigger || document.activeElement === document.body;
      setError(describeRemovalFileError(e, "store"), focus);
    }
  };
  if (!main) return null;
  return <Card className="p-4 flex flex-col gap-3 text-sm">
    {r.attempt ? <>
      <h2 className="font-semibold">{T.fileTitle}</h2>
      <p id={`${id}-help`} className="text-xs text-muted">{T.fileHelp}</p>
      <p id={`${id}-public`} className="text-xs text-muted">{T.filePublic}</p>
      <Button variant="secondary" className="min-h-[44px]"
        aria-describedby={help + (downloaded ? ` ${id}-download` : errorLink)} onClick={() => {
        setDownloaded(false); setError(null);
        try {
          const attempt = r.attempt;
          if (!attempt || !venueConfig.ok) return setError(T.filePrepareFailed, true);
          const current = r.exportFile(attempt.hash);
          // Both snapshots use the canonical public encoding, excluding mutable search progress.
          if (current !== encodeRemovalRecovery(attempt, venueConfig.config)) return setError(T.filePrepareFailed, true);
          const outcome = downloadRemovalFile(current);
          if (outcome === "requested") setDownloaded(true);
          else setError(T.fileDownloadFailed, true);
        } catch {
          setError(T.filePrepareFailed, true);
        }
      }}>{T.fileSave}</Button>
      {downloaded && <p id={`${id}-download`} role="status">{T.fileDownload}</p>}
      {(error === T.fileDownloadFailed || error === T.filePrepareFailed) && <p ref={warning} tabIndex={-1} id={`${id}-error`} role="alert">{error}</p>}
    </> : <details>
      <summary className="cursor-pointer min-h-[44px] py-3">{T.fileTitle}</summary>
      <div className="flex flex-col gap-3 mt-3">
        <p id={`${id}-help`} className="text-xs text-muted">{T.fileHelp}</p>
        <p id={`${id}-public`} className="text-xs text-muted">{T.filePublic}</p>
        <label htmlFor={id}>{T.fileChoose}</label>
        <input ref={picker} id={id} className="min-h-[44px] max-w-full file:min-h-[44px]"
          aria-invalid={invalid} aria-describedby={help + (invalid ? errorLink : "")}
          type="file" accept=".json,application/json" disabled={blocked}
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void choose(file); }} />
        {reading && <p role="status">{T.fileReading}</p>}
        {preview && <>
          <dl className="text-xs break-all"><dt>{T.owner}</dt><dd>{preview.file.main}</dd>
            <dt>{T.target}</dt><dd>{preview.file.proxy}</dd><dt>{T.hash}</dt><dd>{preview.file.hash}</dd></dl>
          <p id={`${id}-review`}>{T.fileReview}</p>
          <p id={`${id}-blocks`}>{T.fileBlocks}</p>
          <Button className="min-h-[44px]" aria-describedby={`${id}-review ${id}-blocks${errorLink}`}
            disabled={blocked || reading} onClick={event => { void useFile(event.currentTarget); }}>{r.busy ? T.fileSaving : T.fileUse}</Button>
          <Button className="min-h-[44px]" variant="secondary" disabled={r.busy} onClick={() => {
            generation.current++;
            setPreview(null);
            setError(null);
            setReading(false);
            picker.current?.focus();
          }}>{T.fileCancel}</Button>
        </>}
        {error && <p ref={warning} tabIndex={-1} id={`${id}-error`} role="alert">{error}</p>}
      </div>
    </details>}
  </Card>;
}
