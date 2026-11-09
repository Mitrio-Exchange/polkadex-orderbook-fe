import { useId, useState } from "react";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { removalNodeUrl } from "@/lib/account/removalNode";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { RECOVERY_PRIVACY } from "@/copy/recoveryPrivacy";
import { Button, Input } from "@/ui";

export function RemovalNodeChoice({ recovery: r, hash }: { recovery: ReturnType<typeof useDeviceRemovalRecovery>; hash: string }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  return <details className="text-sm">
    <summary className="cursor-pointer">{T.nodeTitle}</summary>
    <form className="flex flex-col gap-3 mt-3" onSubmit={(e) => {
      e.preventDefault(); if (r.busy) return;
      let node: string;
      try { node = removalNodeUrl(url); } catch { setError(T.nodeUrl); return; }
      setError(null);
      // Search failures remain visible in the shared status panel.
      void r.checkAtNode(hash, node).catch(() => undefined);
    }}>
      <p className="text-xs text-muted">{T.nodeHelp}</p>
      <p className="text-xs text-muted">{T.nodeTrust}</p>
      <p className="text-xs text-muted">{T.nodeUnverified}</p>
      <p id={`${id}-privacy`} className="text-xs text-muted"><span>{RECOVERY_PRIVACY.reports}</span>{" "}<span>{RECOVERY_PRIVACY.node}</span></p>
      <label htmlFor={id}>{T.nodeLabel}</label>
      <Input id={id} value={url} onChange={(e) => { setUrl(e.target.value); setError(null); }}
        inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
        disabled={r.busy} aria-invalid={!!error} aria-describedby={`${id}-privacy${error ? ` ${id}-error` : ""}`} />
      {error && <p id={`${id}-error`} role="alert">{error}</p>}
      <p className="text-xs text-muted">{T.nodeScope}</p>
      <Button type="submit" variant="secondary" disabled={r.busy || !url.trim()}>{T.nodeCheck}</Button>
      <p className="text-xs text-muted">{T.nodeDefault}</p>
    </form>
  </details>;
}
