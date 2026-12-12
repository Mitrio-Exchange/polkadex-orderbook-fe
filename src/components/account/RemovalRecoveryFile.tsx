import { useEffect, useId, useRef, useState } from "react";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { venueConfig } from "@/config/venue";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { assertRecoveryContext, parseRemovalRecovery, type RemovalRecoveryFile as RequestFile } from "@/lib/account/removalRecoveryFile";
import { downloadRemovalFile, readRemovalFile } from "@/lib/account/removalRecoveryIO";
import { describeRemovalFileError } from "@/lib/account/deviceRemoval";
import { VenueError } from "@/venue/errors";
import { Button, Card } from "@/ui";

export function RemovalRecoveryFile({ main, recovery: r }: { main: string; recovery: ReturnType<typeof useDeviceRemovalRecovery> }) {
  const id = useId();
  const generation = useRef(0);
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<{ text: string; file: RequestFile } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  useEffect(() => () => { generation.current++; }, [main]);
  useEffect(() => {
    if (r.attempt) { generation.current++; setPreview(null); setError(null); setReading(false); }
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
  const useFile = async () => {
    if (!preview || blocked || reading) return;
    const ticket = ++generation.current; setError(null);
    try { await r.restore(preview.text); if (generation.current === ticket) setPreview(null); }
    catch (e) { if (generation.current === ticket) setError(describeRemovalFileError(e, "store")); }
  };
  if (!main) return null;
  return <Card className="p-4 flex flex-col gap-3 text-sm">
    {r.attempt ? <>
      <h2 className="font-semibold">{T.fileTitle}</h2>
      <p className="text-xs text-muted">{T.fileHelp}</p>
      <p className="text-xs text-muted">{T.filePublic}</p>
      <Button variant="secondary" onClick={() => {
        setDownloaded(false); setError(null);
        try { downloadRemovalFile(r.exportFile(r.attempt!.hash)); setDownloaded(true); }
        catch { setError(T.fileDownloadFailed); }
      }}>{T.fileSave}</Button>
      {downloaded && <p role="status">{T.fileDownload}</p>}
      {error === T.fileDownloadFailed && <p role="alert">{error}</p>}
    </> : <details>
      <summary className="cursor-pointer">{T.fileTitle}</summary>
      <div className="flex flex-col gap-3 mt-3">
        <p className="text-xs text-muted">{T.fileHelp}</p>
        <p className="text-xs text-muted">{T.filePublic}</p>
        <label htmlFor={id}>{T.fileChoose}</label>
        <input id={id} type="file" accept=".json,application/json" disabled={blocked}
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void choose(file); }} />
        {reading && <p role="status">{T.fileReading}</p>}
        {preview && <>
          <dl className="text-xs break-all"><dt>{T.owner}</dt><dd>{preview.file.main}</dd>
            <dt>{T.target}</dt><dd>{preview.file.proxy}</dd><dt>{T.hash}</dt><dd>{preview.file.hash}</dd></dl>
          <p>{T.fileReview}</p><p>{T.fileBlocks}</p>
          <Button disabled={blocked || reading} onClick={() => { void useFile(); }}>{r.busy ? T.fileSaving : T.fileUse}</Button>
          <Button variant="secondary" disabled={r.busy} onClick={() => { generation.current++; setPreview(null); setError(null); setReading(false); }}>{T.fileCancel}</Button>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>}
  </Card>;
}
