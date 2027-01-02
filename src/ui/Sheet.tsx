import type { PropsWithChildren, ReactNode } from "react";
import { DialogPanel } from "./DialogPanel";
import { cn } from "./index";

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
  scrollable,
  children,
}: PropsWithChildren<{ open: boolean; scrollable?: boolean; onClose?: () => void; label?: string; labelledBy?: string; children: ReactNode }>) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60"
      onKeyDownCapture={event => {
        // The key that opened the sheet may still be held when focus moves to Confirm.
        if (event.repeat && (event.key === "Enter" || event.key === " ") &&
            event.target instanceof HTMLButtonElement) event.preventDefault();
      }}
      onMouseDown={event => {
        // The second press on the opener can land on the new backdrop.
        if (event.target === event.currentTarget && event.detail > 1) event.preventDefault();
      }}
      onClickCapture={event => {
        // Depending on the viewport, the opener can also line up with Confirm.
        if (event.detail > 1 && (event.target === event.currentTarget ||
            (event.target instanceof Element && event.target.closest("button")))) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClick={onClose}
    >
      <DialogPanel label={label} labelledBy={labelledBy} onClose={onClose}
        className={cn(
          "w-full sm:max-w-md bg-surface border border-border shadow-2xl",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-text focus-visible:-outline-offset-4",
          "rounded-t-2xl sm:rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          scrollable && "max-h-[100dvh] overflow-y-auto overscroll-contain",
          "animate-sheet motion-reduce:animate-fade"
        )}
      >
        {children}
      </DialogPanel>
    </div>
  );
}
