import { useEffect, useRef, type PropsWithChildren, type ReactNode, type KeyboardEvent } from "react";

import { cn } from "./index";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * A sheet: slides up from the bottom on a phone, sits in the middle on a wide
 * screen (docs/UX.md section 4). It is a modal dialog:
 *
 * - focus moves in when it opens (to an autoFocus control if the content has
 *   one, else the panel) and back to where it was when it closes, so Back
 *   always returns the user exactly where they were;
 * - Tab stays inside it;
 * - Esc and the backdrop close it, unless `onClose` is left out while something
 *   must not be interrupted (an order on its way);
 * - Esc is handled on the panel, not the window, so Esc in a dialog opened on
 *   top of this one closes only that one.
 *
 * Focus is moved once per opening, not on every render: the parent re-renders
 * on every keystroke and every book update, and moving focus each time would
 * pull it out of the button the user is about to press.
 */
export function Sheet({
  open,
  onClose,
  label,
  labelledBy,
  children,
}: PropsWithChildren<{ open: boolean; onClose?: () => void; label?: string; labelledBy?: string; children: ReactNode }>) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Where focus was before opening, read while rendering the opening: by the time an effect runs,
  // the content's autoFocus has already moved focus inside.
  const wasOpen = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);
  if (open && !wasOpen.current) returnTo.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;

  useEffect(() => {
    if (!open) return;
    const before = returnTo.current;
    // Let the content's autoFocus win; only take focus if nothing inside has it.
    const id = requestAnimationFrame(() => {
      if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus();
    });
    return () => {
      cancelAnimationFrame(id);
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && close.current) {
      e.stopPropagation();
      close.current();
      return;
    }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(item =>
      item.tabIndex >= 0 && !item.matches(":disabled, input[type=hidden]") &&
      !item.closest("[hidden], [inert]") && (item.checkVisibility?.({ visibilityProperty: true }) ?? true)
    );
    if (items.length === 0) {
      e.preventDefault();
      panel.current.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60" onClick={() => close.current?.()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        onKeyDown={onKeyDown}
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
