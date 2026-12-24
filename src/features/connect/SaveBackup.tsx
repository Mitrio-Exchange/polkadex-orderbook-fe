import { useState } from "react";
import { backupPasswordIssue } from "@/lib/account/downloadBackup";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { Button, Field, Input } from "@/ui";

/**
 * "Save a backup file" on the done screen (review 2026-11-18, 3.2 S3).
 *
 * The same encrypted export as the device page (`downloadKeyBackup` through the
 * provider's `onExportTradeAccount`), offered where the recovery phrase used to
 * be shown in clear text. A new key has no unlock password (decision K1's
 * default), so only the file's own password is asked for, twice.
 */
export function SaveBackup({ account, onExport }: {
  account: unknown;
  onExport?: (v: { account: unknown; password: string; backupPassword: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  if (!account) return <p className="text-xs text-muted">{S.backupMissing}</p>;
  if (!open) return <Button full variant="secondary" onClick={() => setOpen(true)}>{S.backupTitle}</Button>;

  const save = () => {
    setError(null);
    setStarted(false);
    const issue = backupPasswordIssue(password, repeated);
    if (issue) { setError(issue); return; }
    if (!onExport) { setError(R.backupUnavailable); return; }
    try {
      onExport({ account, password: "", backupPassword: password });
      setPassword("");
      setRepeated("");
      setStarted(true);
    } catch {
      setError(R.backupFailed);
    }
  };

  return <section aria-label={S.backupTitle} className="w-full text-left flex flex-col gap-2">
    <p className="text-xs text-muted">{S.backupWhy} {R.backupHelp} {R.backupRisk}</p>
    <Field label={R.backupPassword}>
      <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
    </Field>
    <p className="text-xs text-muted">{R.backupPasswordHelp}</p>
    <Field label={R.backupConfirm}>
      <Input type="password" autoComplete="new-password" value={repeated} onChange={(e) => setRepeated(e.target.value)} />
    </Field>
    {error && <p role="alert" className="text-xs text-failure">{error}</p>}
    {started && <p role="status" className="text-xs">{R.backupStarted}</p>}
    <Button full variant="secondary" onClick={save}>{S.download}</Button>
  </section>;
}
