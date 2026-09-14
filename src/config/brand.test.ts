import { describe, expect, it } from "vitest";

import { BRAND, CHAIN, CODENAME } from "./brand";

/*
 * These assert INVARIANTS, not the current name.
 *
 * A test pinning `BRAND.name` to a literal would fail on the next rebrand while
 * proving nothing - it restates the file it is testing. Rule 14: copy has one
 * home and tests do not duplicate it. The brand guard enforces that here too,
 * which is how this very comment got caught on its first draft.
 *
 * What is worth enforcing is the set of properties a rename can silently break.
 */

describe("brand invariants", () => {
  it("has no empty required field", () => {
    // An empty name renders as a blank header, an empty title as a blank tab.
    // Both look like a loading state rather than a bug, so nobody reports them.
    for (const key of ["name", "shortName", "wordmark", "tagline", "domain", "walletAppName", "bridgeAppName"] as const) {
      expect(String(BRAND[key]).trim().length).toBeGreaterThan(0);
    }
  });

  it("reconstructs the wordmark from its two halves", () => {
    /*
      The logo renders lead + accent, and `wordmark` is used elsewhere. If they
      disagree, the header says one thing and a share card says another - and
      the split is the field most likely to be forgotten in a rename, because
      the name reads correctly in every other place.
    */
    const joined = [BRAND.wordmarkLead, BRAND.wordmarkAccent].filter(Boolean).join(" ");
    expect(joined).toBe(BRAND.wordmark);
  });

  it("shows the user the same name in a wallet approval as on the site", () => {
    /*
      A mismatch here reads as a phishing attempt. Someone who connected to a
      site called X and is asked to approve a signature for Y is correct to
      refuse, and that is the most expensive moment to lose them.
    */
    expect(BRAND.walletAppName).toBe(BRAND.name);
    expect(BRAND.bridgeAppName.startsWith(BRAND.name)).toBe(true);
  });

  it("keeps the domain free of a scheme or a trailing slash", () => {
    // It is concatenated into canonical URLs and share metadata; a scheme here
    // produces https://https://...
    expect(BRAND.domain).not.toContain("://");
    expect(BRAND.domain.endsWith("/")).toBe(false);
    expect(BRAND.domain).toContain(".");
  });

  it("titles a page and the bare app differently", () => {
    expect(BRAND.titleTemplate()).toBe(BRAND.name);
    expect(BRAND.titleTemplate("Trade")).toContain("Trade");
    expect(BRAND.titleTemplate("Trade")).toContain(BRAND.name);
  });

  it("keeps the short form short enough for a nav bar", () => {
    // It exists for tight spaces. If it is not shorter than the full name it is
    // not doing its job, and callers will invent their own abbreviation.
    expect(BRAND.shortName.length).toBeLessThanOrEqual(BRAND.name.length);
  });

  it("does not let the settlement chain drift into the brand", () => {
    /*
      CHAIN is fact, BRAND is product. A rebrand that rewrote "Polkadex" would
      make the app claim to settle somewhere it does not, and a chain migration
      that rewrote the product name would be equally wrong in the other
      direction.
    */
    expect(CHAIN.name).toBe("Polkadex");
    expect(CHAIN.nativeSymbol).toBe("PDEX");
    expect(BRAND.name).not.toContain(CHAIN.name);
  });

  it("keeps a codename that survives rebrands", () => {
    // Used in logs and analytics, where a renamed dimension breaks every
    // historical comparison.
    expect(CODENAME).toBe("MM");
  });
});
