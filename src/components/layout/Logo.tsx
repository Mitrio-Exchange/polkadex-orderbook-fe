import { cn } from "@/ui";
import { BRAND } from "@/config/brand";

/**
 * The product mark and wordmark.
 *
 * FOUR MARKS SHIP, ONE IS ACTIVE.
 * Choosing a logo is not a code decision, and the last two rebrands each cost a
 * redraw. All four candidates live here as data; switching is changing
 * `ACTIVE_MARK` on the next line. That costs a few hundred bytes and removes the
 * reason to ever say "we would have to redo the logo".
 *
 * Every mark uses `currentColor` and is driven by `--accent`, so none of them
 * carries a hardcoded brand colour - the same rule the wordmark follows.
 *
 * THE WORDMARK IS NOT SPLIT.
 * `brand.ts` warns against a two-tone split inside a single word, which is what
 * the old two-tone lockup did. The current name has no morpheme to break at, so
 * the mark carries the accent and the wordmark stays in text colour.
 */
export const ACTIVE_MARK: MarkName = "depth-m";

export type MarkName = "depth-m" | "match" | "aperture" | "book";

/**
 * A. Depth M. Five bars, high at the edges and low in the middle.
 *
 * The silhouette is an M and it is also an order book: depth falls toward the
 * spread and rises on both sides. It is the only candidate that is both a
 * letterform for the new name and a true picture of the product.
 */
function DepthM() {
  return (
    <>
      <rect x="1" y="4" width="4.6" height="24" rx="1.6" />
      <rect x="7.6" y="11" width="4.6" height="17" rx="1.6" />
      <rect x="14.2" y="18" width="4.6" height="10" rx="1.6" />
      <rect x="20.8" y="11" width="4.6" height="17" rx="1.6" />
      <rect x="27.4" y="4" width="4.6" height="24" rx="1.6" />
    </>
  );
}

/**
 * B. The Match. Two chevrons converging on one line.
 *
 * Mitra means covenant. A trade is the moment two sides agree a price, and the
 * vertical offset says bid and ask rather than symmetry.
 */
function Match() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7 L15 15.1 L4 23.2" />
      <path d="M28 8.8 L17 16.9 L28 25" opacity="0.55" />
    </g>
  );
}

/**
 * C. Aperture. An open ring around a core.
 *
 * Mitra is also the solar deity, which is where the gold comes from. The gap is
 * the point: the ring never closes around the user's funds.
 */
function Aperture() {
  return (
    <g>
      <circle
        cx="16" cy="16" r="12.2"
        fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"
        strokeDasharray="52 24" transform="rotate(-58 16 16)"
      />
      <circle cx="16" cy="16" r="4.1" />
    </g>
  );
}

/** D. The Book. Resting orders at four price levels against the far edge. */
function Book() {
  return (
    <>
      <rect x="2" y="5" width="11" height="3.4" rx="1.7" opacity="0.45" />
      <rect x="2" y="11" width="16" height="3.4" rx="1.7" opacity="0.7" />
      <rect x="2" y="17" width="21" height="3.4" rx="1.7" />
      <rect x="2" y="23" width="14" height="3.4" rx="1.7" opacity="0.7" />
      <rect x="25.6" y="5" width="4.4" height="21.4" rx="2.2" opacity="0.28" />
    </>
  );
}

const MARKS: Record<MarkName, () => JSX.Element> = {
  "depth-m": DepthM,
  match: Match,
  aperture: Aperture,
  book: Book,
};

/**
 *   <Logo />                        full lockup
 *   <Logo withWordmark={false} />   mark only, for favicon and collapsed nav
 *   <Logo mark="aperture" />        preview another candidate
 */
export function Logo({
  size = 25,
  withWordmark = true,
  mark = ACTIVE_MARK,
  className,
}: {
  size?: number;
  withWordmark?: boolean;
  mark?: MarkName;
  className?: string;
}) {
  const Mark = MARKS[mark] ?? MARKS[ACTIVE_MARK];

  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className="text-accent block"
        fill="currentColor"
        role="img"
        aria-label={`${BRAND.name} logo`}
      >
        <Mark />
      </svg>
      {withWordmark && (
        <span className="font-bold text-[17px] tracking-tight leading-none text-text">
          {BRAND.wordmarkLead}
          {BRAND.wordmarkLead && BRAND.wordmarkAccent ? " " : ""}
          {BRAND.wordmarkAccent && (
            <span className="text-accent">{BRAND.wordmarkAccent}</span>
          )}
        </span>
      )}
    </span>
  );
}
