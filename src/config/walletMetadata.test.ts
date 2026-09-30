import { describe, it, expect } from "vitest";

import { BRAND } from "./brand";
import { walletMetadataUrl, bridgeProjectId } from "./walletMetadata";

describe("walletMetadataUrl", () => {
  it("declares the page's own origin, whatever the env says", () => {
    /*
      It used to come from APP_URL, which OFE's env file sets to OFE's host, so
      this app told wallets it was a different site - the mismatch WalletConnect
      verification exists to flag. Learnings 9.6: ask the browser.
    */
    expect(walletMetadataUrl("https://varuna.exchange")).toBe("https://varuna.exchange");
    expect(walletMetadataUrl("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("falls back to the brand domain only when there is no usable origin", () => {
    for (const v of [null, undefined, "", "null", "file://", "https://x.test/path"]) {
      expect(walletMetadataUrl(v)).toBe(`https://${BRAND.domain}`);
    }
  });
});

describe("bridgeProjectId", () => {
  it("passes a real id through and treats blank as absent", () => {
    expect(bridgeProjectId("abc123")).toBe("abc123");
    expect(bridgeProjectId("  abc123 ")).toBe("abc123");
    for (const v of [undefined, null, "", "   "]) expect(bridgeProjectId(v)).toBe("");
  });
});
