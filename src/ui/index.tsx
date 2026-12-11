import cx from "classnames";
import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  PropsWithChildren,
  ReactNode,
  SelectHTMLAttributes,
  useEffect,
  useId,
} from "react";
import { RiCloseLine } from "@remixicon/react";

export const cn = cx;

/* ---------------- Button ---------------- */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
type BtnSize = "sm" | "md" | "lg";
export function Button({
  variant = "primary",
  size = "md",
  full,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: BtnSize;
  full?: boolean;
}) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes: Record<BtnSize, string> = {
    sm: "px-3 py-2 text-[0.8125rem]",
    md: "px-4 py-2.5 text-sm",
    lg: "px-5 py-3.5 text-sm",
  };
  const variants: Record<BtnVariant, string> = {
    primary: "text-on-accent bg-accent hover:bg-accent-2",
    secondary: "bg-surface-2 text-text border border-border hover:border-accent",
    ghost: "bg-transparent text-muted border border-border hover:text-text",
    danger: "text-white bg-down hover:brightness-110",
    success: "text-white bg-up hover:brightness-110",
  };
  return (
    <button
      className={cn(base, sizes[size], variants[variant], full && "w-full", className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function IconButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "grid place-items-center w-9 h-9 rounded-lg text-muted hover:text-text hover:bg-surface-2 transition",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------------- Card ---------------- */
export function Card({
  className,
  children,
  ...rest
}: PropsWithChildren<{ className?: string } & React.HTMLAttributes<HTMLDivElement>>) {
  return (
    <div
      className={cn("bg-surface border border-border rounded-xl", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-md",
}: PropsWithChildren<{
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  width?: string;
}>) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className={cn(
          "w-full bg-surface border border-border rounded-xl shadow-2xl animate-fade mt-10 sm:mt-0",
          width
        )}
        role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div id={titleId} className="font-bold text-base">{title}</div>
            <IconButton onClick={onClose} aria-label="Close">
              <RiCloseLine className="w-5 h-5" />
            </IconButton>
          </div>
        )}
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Inputs ---------------- */
export function Field({
  label,
  children,
  hint,
}: PropsWithChildren<{ label?: string; hint?: string }>) {
  return (
    <label className="block mb-3.5">
      {label && (
        <span className="block text-xs font-semibold text-muted mb-1.5">{label}</span>
      )}
      {children}
      {hint && <span className="block text-xs text-muted mt-1.5">{hint}</span>}
    </label>
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full bg-surface-2 border border-border rounded-xl px-3.5 py-3 text-sm font-medium text-text outline-none focus:border-accent",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full bg-surface-2 border border-border rounded-xl px-3.5 py-3 text-sm font-semibold text-text outline-none focus:border-accent",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs({
  value,
  onChange,
  items,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: ReactNode }[];
  className?: string;
}) {
  return (
    <div className={cn("flex gap-1 overflow-x-auto no-scrollbar", className)}>
      {items.map((it) => (
        <button
          key={it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            "px-3.5 py-2 text-[13px] font-semibold rounded-lg whitespace-nowrap transition",
            value === it.value
              ? "bg-surface-2 text-text border border-border"
              : "text-muted hover:text-text border border-transparent"
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Segmented ---------------- */
export function Segmented({
  value,
  onChange,
  items,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: ReactNode }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex bg-surface-2 border border-border rounded-xl overflow-hidden",
        className
      )}
    >
      {items.map((it) => (
        <button
          key={it.value}
          onClick={() => onChange(it.value)}
          aria-pressed={value === it.value}
          className={cn(
            // Side padding, so the words of two segments never touch when the control is only as wide as its words.
            "flex-1 px-3 py-2.5 text-[13px] font-semibold transition",
            value === it.value ? "bg-accent text-on-accent" : "text-muted hover:text-text"
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Misc ---------------- */
/**
 * `role="status"` is not decoration.
 *
 * A bare spinning div is invisible to a screen reader: it announces nothing
 * while the page waits, so a non-sighted user cannot tell a loading list from
 * an empty one. The role and label fix that.
 *
 * They are also the stable handle tests should grab. A test that reached for a
 * CSS class here (`.animate-spin`, guessed from Tailwind) silently matched
 * nothing and passed a `toBeNull()` assertion about the spinner's absence while
 * the spinner was on screen. An assertion that cannot fail is worse than one
 * that does. A missing role breaks the test loudly.
 */
export const Spinner = ({ className }: { className?: string }) => (
  <div className={cn("spinner", className)} role="status" aria-label="Loading" />
);

export function Badge({ children, tone = "accent" }: PropsWithChildren<{ tone?: "accent" | "up" | "down" | "muted" }>) {
  const tones = {
    accent: "bg-accent/15 text-accent-2 border-accent/30",
    up: "bg-up/15 text-up border-up/30",
    down: "bg-down/15 text-down border-down/30",
    muted: "bg-surface-2 text-muted border-border",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border", tones[tone])}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  desc,
  action,
}: {
  icon?: ReactNode;
  title: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 gap-3">
      {icon && <div className="text-3xl opacity-60">{icon}</div>}
      <div className="font-semibold">{title}</div>
      {desc && <div className="text-sm text-muted max-w-xs">{desc}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("animate-pulse bg-surface-2 rounded-lg", className)} />
);
