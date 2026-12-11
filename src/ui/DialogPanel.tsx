import { useEffect, useRef, type KeyboardEvent, type PropsWithChildren } from "react";

const controls = 'button, a[href], input, select, textarea, summary, [tabindex]';

function canTabTo(element: HTMLElement) {
  if (element.tabIndex < 0 || element.matches(":disabled, input[type=hidden]") || element.closest("[hidden], [inert]")) return false;
  const closed = element.closest("details:not([open])");
  if (closed && !closed.querySelector(":scope > summary")?.contains(element)) return false;
  return element.checkVisibility?.({ visibilityProperty: true }) ?? true;
}

/** Shared keyboard behavior for the wallet dialogs and responsive transaction sheets. */
export function DialogPanel({ onClose, label, labelledBy, className, children }: PropsWithChildren<{
  onClose?: () => void; label?: string; labelledBy?: string; className: string;
}>) {
  const panel = useRef<HTMLDivElement>(null);
  // Capture on mount, before React applies autoFocus to a child.
  const opener = useRef(document.activeElement);
  useEffect(() => {
    const node = panel.current!;
    const doc = node.ownerDocument;
    if (!node.contains(doc.activeElement)) node.focus();

    let focused: Element | null;
    const trackFocus = () => {
      const active = doc.activeElement;
      focused = active?.closest('[role="dialog"]') === node ? active : null;
    };
    trackFocus();
    doc.addEventListener("focusin", trackFocus);
    // Advancing a wallet step can remove its focused button. Keep Tab and Escape
    // working in this dialog when the browser falls back to the page body.
    const observer = new MutationObserver(() => {
      if (focused && doc.activeElement === doc.body && !node.contains(focused)) node.focus();
    });
    observer.observe(node, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      doc.removeEventListener("focusin", trackFocus);
      if ((doc.activeElement === doc.body || node.contains(doc.activeElement)) && opener.current instanceof HTMLElement) {
        opener.current.focus();
      }
    };
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key !== "Tab") return;
    event.stopPropagation();
    const node = event.currentTarget;
    const items = Array.from(node.querySelectorAll<HTMLElement>(controls)).filter(canTabTo);
    const first = items[0];
    const last = items[items.length - 1];
    const active = node.ownerDocument.activeElement;
    if (!first || (event.shiftKey ? active === first || active === node : active === last)) {
      event.preventDefault();
      (event.shiftKey ? last ?? node : first ?? node).focus();
    }
  }

  return <div ref={panel} role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : label}
    aria-labelledby={labelledBy} tabIndex={-1} onKeyDown={handleKey}
    onClick={event => event.stopPropagation()} className={className}>
    {children}
  </div>;
}
