import cx from "classnames";
import { DialogPanel } from "./DialogPanel";
import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  PropsWithChildren,
  ReactNode,
  SelectHTMLAttributes,
  useId,
} from "react";
import { RiCloseLine } from "@remixicon/react";
import { SHELL } from "@/copy/shell";

export const cn = cx;

/* ---------------- Button ---------------- */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "buy" | "sell";
type BtnSize = "sm" | "md" | "lg";
const sideClasses = {
  buy: "primary-action text-on-action bg-up",
  sell: "primary-action text-on-action bg-down",
};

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
    sm: "px-3 py-2 text-[13px]",
    md: "px-4 py-2.5 text-sm",
    lg: "px-5 py-3.5 text-sm",
  };
  const variants: Record<BtnVariant, string> = {
    primary: "primary-action text-on-accent bg-accent",
    secondary: "bg-surface-2 text-text border border-border hover:border-accent",
    ghost: "bg-transparent text-muted border border-border hover:text-text",
    danger: "primary-action text-on-action bg-failure",
    ...sideClasses,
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
  responsiveHeading = false,
}: PropsWithChildren<{
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  width?: string;
  responsiveHeading?: boolean;
}>) {
  const titleId = useId();
  const Title = responsiveHeading ? "h2" : "div";
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 max-w-[100vw] max-h-[100dvh] flex items-start justify-center bg-black/60 p-[16px] overflow-y-auto"
      onClick={onClose}
    >
      <DialogPanel onClose={onClose} labelledBy={title ? titleId : undefined}
        className={cn(
          "w-full min-w-0 bg-surface border border-border rounded-xl shadow-2xl animate-fade mt-[40px] sm:my-auto [overflow-wrap:anywhere]",
          width
        )}
      >
        {title && (
          <div className={cn(
            "flex items-center justify-between py-[16px] border-b border-border",
            responsiveHeading ? "flex-wrap-reverse gap-[8px] px-[12px]" : "px-[20px]"
          )}>
            <Title id={titleId} className={cn(
              "font-bold text-base",
              responsiveHeading && "min-w-0 flex-[1_1_min-content] [overflow-wrap:break-word]"
            )}>{title}</Title>
            <IconButton onClick={onClose} aria-label={SHELL.close} className={cn(
              "min-w-[44px] min-h-[44px]",
              responsiveHeading && "shrink-0 ml-auto max-w-[44px] max-h-[44px]"
            )}>
              <RiCloseLine className="w-[20px] h-[20px]" />
            </IconButton>
          </div>
        )}
        <div className="p-[20px]">{children}</div>
      </DialogPanel>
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
          aria-pressed={value === it.value}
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
  besidePrimary = false,
}: {
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: ReactNode; side?: keyof typeof sideClasses }[];
  className?: string;
  besidePrimary?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex border border-border rounded-xl overflow-hidden",
        besidePrimary ? "bg-surface" : "bg-surface-2",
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
            "flex-1 px-3 py-2.5 text-[13px] font-semibold",
            // Change the label and fill together to preserve contrast during selection.
            "motion-safe:transition-shadow",
            it.side && "focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text",
            besidePrimary && "min-h-[44px] min-w-0 [overflow-wrap:anywhere] border-b-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-text",
            value !== it.value ? cn("text-muted hover:text-text", besidePrimary && "border-transparent")
              : it.side ? sideClasses[it.side]
              : besidePrimary ? "bg-surface-2 text-text border-current" : "bg-accent text-on-accent"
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
  <div className={cn("spinner", className)} role="status" aria-label={SHELL.loading} />
);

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
