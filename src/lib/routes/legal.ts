/**
 * The legal routes, in one place, because two things need to agree about them.
 *
 * `App.tsx` registers them and `lib/maintenance.ts` keeps them reachable while
 * the exchange is closed. Those were written a commit apart, and the
 * maintenance allowlist named paths that did not exist yet - a list referring
 * to nothing, which is the mirror image of config nothing reads and rots just
 * as quietly.
 *
 * Both now read this, and `legal.test.ts` asserts the allowlist and the
 * registered routes are the same set. Adding a legal page without keeping it
 * reachable during maintenance is now a failing test rather than a discovery.
 *
 * Import-free.
 */

export const LEGAL = {
  /** Index, linking to both documents. */
  root: "/legal",
  terms: "/terms",
  privacy: "/privacy",
} as const;

export type LegalDoc = "terms" | "privacy";

export const LEGAL_ROUTES: readonly string[] = [
  LEGAL.root,
  LEGAL.terms,
  LEGAL.privacy,
] as const;
