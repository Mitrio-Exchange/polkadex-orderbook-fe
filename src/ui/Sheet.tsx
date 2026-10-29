import { useEffect, useRef, type PropsWithChildren, type ReactNode } from "react";

import { cn } from "./index";

/**
 * A sheet: slides up from the bottom on a phone, sits in the middle on a wide
 * screen (docs/UX.md section 4). It is a dialog: Esc and the backdrop close it,
 * focus moves into it when it opens and back to where it was when it closes,
 * so Back always returns the user exactly where they were.
 *
 * `onClose` is left out while something must not be interrupted (an order on
 * its way): the sheet then ignores Esc and the backdrop.
 */
export function Sheet({
  open,
  onClose,
  label,
  children,
}: PropsWithChildren<{ open: boolean; onClose?: () => void; label: string; children: ReactNode }>) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60" onClick={() => onClose?.()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "w-full sm:max-w-md bg-surface border border-border shadow-2xl outline-none",
          "rounded-t-2xl sm:rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          "animate-sheet motion-reduce:animate-fade"
        )}
      >
        {children}
      </div>
    </div>
  );
}
