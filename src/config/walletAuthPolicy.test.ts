import { describe, expect, it } from "vitest";

import {
  LIBRARY_DEFAULT_AUTH,
  WALLET_AUTH_POLICY,
  buildsAuthConnector,
} from "./walletAuthPolicy";

describe("wallet auth policy", () => {
  it("stops the library building the auth connector", () => {
    /*
      Asserted through the LIBRARY'S OWN expression, not against our values.
      Checking `email === false` would only prove we wrote what we wrote; this
      proves the connector - and therefore the WalletConnect-hosted iframe - is
      not constructed.
    */
    expect(buildsAuthConnector(WALLET_AUTH_POLICY)).toBe(false);
  });

  it("demonstrates that the defaults DO build it, so the policy is doing work", () => {
    // If this ever fails, the library changed and the policy may be moot - which
    // is worth knowing either way.
    expect(buildsAuthConnector(LIBRARY_DEFAULT_AUTH)).toBe(true);
  });

  it("needs BOTH halves, which is the trap", () => {
    /*
      The guard is `mergedAuth.email || mergedAuth.socials?.length`. Disabling
      one alone changes nothing, and a reviewer trimming what looks like a
      redundant line would silently restore the iframe.
    */
    expect(buildsAuthConnector({ email: false, socials: LIBRARY_DEFAULT_AUTH.socials })).toBe(true);
    expect(buildsAuthConnector({ email: true, socials: [] })).toBe(true);
    expect(buildsAuthConnector({ email: false, socials: [] })).toBe(false);
  });

  it("treats an omitted key as the library does - absent means default", () => {
    // `auth = {}` is the parameter default, and the merge fills it from
    // defaultAuth. So "we did not set it" is not "we disabled it".
    expect(buildsAuthConnector({})).toBe(false);
    expect(buildsAuthConnector({ ...LIBRARY_DEFAULT_AUTH, ...{} })).toBe(true);
  });

  it("records the seven providers, so a change to the list is visible in a diff", () => {
    expect([...LIBRARY_DEFAULT_AUTH.socials].sort()).toEqual([
      "apple", "discord", "facebook", "farcaster", "github", "google", "x",
    ]);
  });
});
