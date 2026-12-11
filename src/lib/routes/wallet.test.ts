import { describe, expect, it } from "vitest";

import {
  LEGACY_ROUTES,
  WALLET,
  depositLink,
  resolveLegacyRoute,
  transferLink,
} from "./wallet";

describe("resolveLegacyRoute", () => {
  it("redirects every path that was live during the testnet", () => {
    /*
      Links to these were shared with testers. Section 5.2 of the UX learnings:
      a broken link is worse than a missing one, because someone with a real
      problem clicks it and concludes the product is unmaintained.
    */
    expect(resolveLegacyRoute("/deposit")).toBe(WALLET.deposit);
    expect(resolveLegacyRoute("/withdraw")).toBe(WALLET.withdraw);
    expect(resolveLegacyRoute("/transfer")).toBe(WALLET.transfer);
    expect(resolveLegacyRoute("/bridge")).toBe(WALLET.bridge);
    expect(resolveLegacyRoute("/balances")).toBe(WALLET.root);
    expect(resolveLegacyRoute("/activity")).toBe(WALLET.activity);
    expect(resolveLegacyRoute("/history")).toBe(WALLET.activity);
  });

  it("routes existing withdrawal bookmarks to the canonical one-screen send form", () => {
    expect(WALLET.withdraw).toBe("/wallet/send");
    expect(resolveLegacyRoute("/wallet/withdraw/?asset=local%3A9")).toBe("/wallet/send?asset=local%3A9");
    expect(resolveLegacyRoute("/wallet/send")).toBeNull();
  });

  it("KEEPS the query string, because pre-selection travels in it", () => {
    // Dropping it lands the user on a blank form having silently discarded
    // their choice - a loss nobody reports, because it looks like the app just
    // asking again.
    expect(resolveLegacyRoute("/deposit?asset=USDT")).toBe(
      `${WALLET.deposit}?asset=USDT`
    );
    expect(resolveLegacyRoute("/transfer?direction=to-trading&asset=PDEX")).toBe(
      `${WALLET.transfer}?direction=to-trading&asset=PDEX`
    );
  });

  it("tolerates a trailing slash, which a pasted link often has", () => {
    expect(resolveLegacyRoute("/deposit/")).toBe(WALLET.deposit);
    expect(resolveLegacyRoute("/balances/")).toBe(WALLET.root);
  });

  it("returns null for anything it does not own", () => {
    // Must not swallow live routes, or the redirect becomes the dead end.
    expect(resolveLegacyRoute("/markets")).toBeNull();
    expect(resolveLegacyRoute("/trading/PDEXUSDT")).toBeNull();
    expect(resolveLegacyRoute("/rewards")).toBeNull();
    expect(resolveLegacyRoute("/")).toBeNull();
    expect(resolveLegacyRoute("")).toBeNull();
  });

  it("never redirects a new route back to itself or elsewhere", () => {
    // A cycle here would be an infinite navigation loop, which is worse than
    // any dead link.
    for (const target of Object.values(WALLET)) {
      expect(resolveLegacyRoute(target)).toBeNull();
    }
  });

  it("routes the accounts screen, which the key-elsewhere message depends on", () => {
    // The message tells a user to export a backup. If this route is missing or
    // renamed, that instruction becomes unactionable again.
    expect(WALLET.accounts).toBe("/wallet/accounts");
    expect(resolveLegacyRoute(WALLET.accounts)).toBeNull();
  });

  it("has no legacy entry pointing outside the wallet", () => {
    const valid = new Set<string>(Object.values(WALLET));
    for (const target of Object.values(LEGACY_ROUTES)) {
      expect(valid.has(target)).toBe(true);
    }
  });
});

describe("transferLink", () => {
  it("carries the direction so the form opens already pointed the right way", () => {
    expect(transferLink("to-trading")).toBe(
      `${WALLET.transfer}?direction=to-trading`
    );
    expect(transferLink("to-funding", "PDEX")).toBe(
      `${WALLET.transfer}?direction=to-funding&asset=PDEX`
    );
  });

  it("produces a link the redirect resolver leaves alone", () => {
    // It is already a new-style path; passing it through the resolver must not
    // rewrite it.
    expect(resolveLegacyRoute(transferLink("to-trading"))).toBeNull();
  });
});

describe("depositLink", () => {
  it("is bare when no asset is chosen", () => {
    expect(depositLink()).toBe(WALLET.deposit);
  });

  it("encodes the asset rather than trusting it", () => {
    expect(depositLink("USD T")).toBe(`${WALLET.deposit}?asset=USD%20T`);
  });
});
