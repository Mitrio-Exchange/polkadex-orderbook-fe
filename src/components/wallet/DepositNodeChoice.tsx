import { useId, useState } from "react";
import type { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { depositNodeUrl } from "@/lib/wallet/depositNode";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { RECOVERY_PRIVACY } from "@/copy/recoveryPrivacy";
import { Button, Input } from "@/ui";

export function DepositNodeChoice({ recovery: r, hash }: { recovery: ReturnType<typeof useDepositRecovery>; hash: string }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  return <details className="text-sm">
    <summary className="cursor-pointer">{T.nodeTitle}</summary>
    <form className="flex flex-col gap-3 mt-3" onSubmit={e => {
      e.preventDefault(); if (r.busy) return;
      let link: string;
      try { link = depositNodeUrl(url); } catch { setError(T.nodeUrl); return; }
      setError(""); void r.checkAtNode(hash, link);
    }}>
      <p className="text-xs text-muted">{T.nodeHelp}</p>
      <p className="text-xs text-muted">{T.nodeTrust}</p>
      <p className="text-xs text-muted">{T.nodeUnverified}</p>
      <p id={`${id}-privacy`} className="text-xs text-muted"><span>{RECOVERY_PRIVACY.reports}</span>{" "}<span>{RECOVERY_PRIVACY.node}</span></p>
      <label htmlFor={id}>{T.nodeLabel}</label>
      <Input id={id} value={url} onChange={e => { setUrl(e.target.value); setError(""); }}
        inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
        disabled={r.busy} aria-invalid={!!error} aria-describedby={`${id}-privacy${error ? ` ${id}-error` : ""}`} />
      {error && <p id={`${id}-error`} role="alert">{error}</p>}
      <p className="text-xs text-muted">{T.nodeScope}</p>
      <Button type="submit" variant="secondary" disabled={r.busy || !url.trim()}>{T.nodeCheck}</Button>
      <p className="text-xs text-muted">{T.nodeDefault}</p>
    </form>
  </details>;
}
