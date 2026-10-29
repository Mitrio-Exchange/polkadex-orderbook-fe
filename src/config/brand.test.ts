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
      CHAIN is fact, BRAND is product. They must stay separable: a rebrand that
      rewrote the chain would make the app claim to settle somewhere it does
      not, and a chain rename that rewrote the product name would be equally
      wrong in the other direction.

      This used to pin both values literally - and then the chain WAS renamed,
      and the test failed for the one reason it should not: reality changed
      correctly. It then asserted that neither name contained the other, which
      stopped being true on purpose when the product took the chain's name
      (the product name now includes the chain name). What must hold is that they are two
      different values in two fields, so one can change without the other.
    */
    expect(BRAND.name).not.toBe(CHAIN.name);
    expect(BRAND.wordmark).not.toBe(CHAIN.name);
    for (const key of ["name", "nativeSymbol", "nativeAssetId"] as const) {
      expect(String(CHAIN[key]).trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps the displayed token symbol separate from the id it transmits", () => {
    /*
      The rename is going out front-end first: the chain and engine still
      identify the native token by the old id, so the app displays one string
      and sends another.

      The property worth asserting is that BOTH exist and are independently
      settable. When they become equal the mapping is over, and
      displaySymbol.test.ts is the test that says so out loud.
    */
    expect(CHAIN.nativeSymbol).toBeDefined();
    expect(CHAIN.nativeAssetId).toBeDefined();
  });

  it("keeps a codename that survives rebrands", () => {
    // Used in logs and analytics, where a renamed dimension breaks every
    // historical comparison.
    expect(CODENAME).toBe("MM");
  });
});
