import { sameAccount } from "@/venue/codec";

/**
 * Whether two addresses name the same account: by its 32 bytes, never by an
 * SS58 spelling (UX learnings 7.6). Identical text always matches, so an
 * address the decoder cannot read is still equal to itself; a missing address
 * never matches.
 */
export const sameAddress = (a: string | null | undefined, b: string | null | undefined): boolean => {
  if (!a || !b) return false;
  if (a === b) return true;
  try { return sameAccount(a, b); } catch { return false; }
};
