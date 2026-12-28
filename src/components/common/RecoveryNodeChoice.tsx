import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { RECOVERY_PRIVACY } from "@/copy/recoveryPrivacy";
import { Button, Input } from "@/ui";

type NodeCopy = Record<
  "nodeTitle" | "nodeUrl" | "nodeHelp" | "nodeTrust" | "nodeUnverified" |
  "nodeLabel" | "nodeScope" | "nodeCheck" | "nodeDefault", string
>;

type Props = {
  copy: NodeCopy;
  busy: boolean;
  onCheckFocus?: (focused: boolean) => void;
  statusId?: string;
  parse: (url: string) => string;
  onCheck: (node: string) => void;
};

export function RecoveryNodeChoice({ copy: T, busy, parse, onCheck, onCheckFocus, statusId }: Props) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  // A default read also locks this form, but only the submitted link owns a status.
  const status = submitted ? statusId : undefined;
  const checking = busy && !!status;
  return <details className="text-sm">
    <summary className="cursor-pointer min-h-[44px]">{T.nodeTitle}</summary>
    <form className="flex flex-col gap-3 mt-3" onSubmit={(e) => {
      e.preventDefault(); if (busy) return;
      let node: string;
      try { node = parse(url); } catch {
        // Commit the error description before focus returns to the input.
        flushSync(() => setError(T.nodeUrl));
        const input = document.getElementById(id);
        input?.focus();
        input?.scrollIntoView?.({ block: "center" });
        return;
      }
      setError(null);
      // Enter in the link field would strand focus when the read locks the input.
      if (onCheckFocus && document.activeElement?.id === id) {
        e.currentTarget.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus();
      }
      setSubmitted(true);
      onCheck(node);
    }}>
      <p className="text-xs text-muted">{T.nodeHelp}</p>
      <p id={`${id}-trust`} className="text-xs text-muted">{T.nodeTrust}</p>
      <p id={`${id}-unverified`} className="text-xs text-muted">{T.nodeUnverified}</p>
      <p id={`${id}-privacy`} className="text-xs text-muted"><span>{RECOVERY_PRIVACY.reports}</span>{" "}<span>{RECOVERY_PRIVACY.node}</span></p>
      <label htmlFor={id}>{T.nodeLabel}</label>
      <Input className="min-h-[44px]" id={id} value={url} onChange={(e) => { setUrl(e.target.value); setError(null); setSubmitted(false); }}
        inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
        disabled={busy} aria-invalid={!!error} aria-describedby={`${id}-privacy${error ? ` ${id}-error` : ""}`} />
      {error && <p id={`${id}-error`} role="alert">{error}</p>}
      <p id={`${id}-scope`} className="text-xs text-muted">{T.nodeScope}</p>
      <Button type="submit" variant="secondary" className="min-h-[44px] aria-disabled:opacity-50"
        aria-describedby={[`${id}-trust ${id}-unverified ${id}-scope`, status].filter(Boolean).join(" ")}
        onFocus={() => onCheckFocus?.(true)} onBlur={() => onCheckFocus?.(false)}
        aria-disabled={checking || undefined} aria-busy={checking || undefined}
        disabled={!url.trim() || (busy && !checking)}>{T.nodeCheck}</Button>
      <p className="text-xs text-muted">{T.nodeDefault}</p>
    </form>
  </details>;
}
