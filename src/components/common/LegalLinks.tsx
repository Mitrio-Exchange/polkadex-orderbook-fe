import { LEGAL, type LegalDoc } from "@/lib/routes/legal";
import { LEGAL_DOCS } from "@/config/legal";
import { routeHref } from "@/config/hosting";
import { cn } from "@/ui";

// Use the same references in the footer, menus and maintenance notice.
// Opening a reference in another tab preserves a trade draft and its connection.
export function LegalLinks({ className }: { className?: string }) {
  const docs = Object.keys(LEGAL_DOCS) as LegalDoc[];
  return (
    <nav
      aria-label="Legal"
      className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted", className)}
    >
      {docs.map((key) => (
        <a
          key={key}
          href={routeHref(LEGAL[key])}
          target="_blank"
          rel="noreferrer noopener"
          className="hover:text-text hover:underline"
        >
          {LEGAL_DOCS[key].title}
        </a>
      ))}
    </nav>
  );
}
