import { cn } from "@/ui";
import { BRAND } from "@/config/brand";

/**
 * Brand mark + wordmark.
 *
 * The mark is an ascending "market depth" motif (three rounded bars) - built
 * from plain rects, recolors with the brand --accent token, and works on any
 * dark/light surface. Replaces the old gradient placeholder square.
 *
 *   <Logo />                       full lockup (mark + wordmark)
 *   <Logo withWordmark={false} />  mark only (favicon / collapsed nav)
 */
export function Logo({
  size = 25,
  withWordmark = true,
  className,
}: {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <svg width={size} height={size} viewBox="0 0 28 28" className="text-accent block" fill="currentColor" aria-hidden>
        <rect x="2" y="16" width="6" height="10" rx="2" opacity="0.4" />
        <rect x="11" y="9" width="6" height="17" rx="2" opacity="0.7" />
        <rect x="20" y="2" width="6" height="24" rx="2" />
      </svg>
      {withWordmark && (
        <span className="font-bold text-[17px] tracking-tight leading-none text-text">
          {BRAND.wordmarkLead}
          {BRAND.wordmarkLead && BRAND.wordmarkAccent ? " " : ""}
          <span className="text-accent">{BRAND.wordmarkAccent}</span>
        </span>
      )}
    </span>
  );
}
