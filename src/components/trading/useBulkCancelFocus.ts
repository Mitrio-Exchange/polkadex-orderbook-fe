import { useEffect, useRef } from "react";

// The review closes before unlock or submission. Its original trigger is
// disabled then, so the dialog cannot always restore focus itself.
export function useBulkCancelFocus(busy: boolean) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (busy) return;
    const button = trigger.current;
    trigger.current = null;
    if (button?.isConnected && document.activeElement === document.body) button.focus();
  }, [busy]);
  return trigger;
}
