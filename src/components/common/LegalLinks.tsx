import { LEGAL, type LegalDoc } from "@/lib/routes/legal";
import { LEGAL_DOCS } from "@/config/legal";
import { routeHref } from "@/config/hosting";
import { cn } from "@/ui";

/**
 * The legal links, once, for every surface that shows them.
 *
 * WHERE THEY ARE, AND WHY NOT IN A FOOTER. A footer costs vertical pixels on
 * every page including the trading screen, and the trading screen has none to
 * spare: learnings 3.1 measured the common Windows laptop at roughly 660 usable
 * pixels of height, and 3.3 records what a height floor does inside an
 * overflow-hidden parent. So these live in the two OVERLAYS - the settings
 * modal and the mobile nav drawer - which are reachable at every width and cost
 * no layout at all.
 *
 * That also respects learnings 5.5: the trading screen is a workspace, and the
 * product owner's rule is to default to excluding links from it. A privacy
 * policy is not something anyone needs while watching a book.
 *
 * ONE ARRAY, TWO SURFACES (learnings 5.9). The desktop Help dropdown and the
 * mobile Help accordion in OFE drifted apart more than once - different items,
 * and different link behaviour - so which product a user saw depended on their
 * window width. There is nothing to drift here.
 *
 * THEY OPEN IN A NEW TAB, DELIBERATELY, EVEN THOUGH THEY ARE INTERNAL ROUTES.
 * Learnings 5.10: a legal page is a REFERENCE LOOKUP, not a destination. In a
 * client-rendered trading app, navigating away unmounts everything - market
 * fetches re-run, websockets reopen, the chart rebuilds - so reading the
 * privacy policy in place costs you your trading view. The test is whether the
 * user intends to come back, not whether the URL is ours.
 */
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
