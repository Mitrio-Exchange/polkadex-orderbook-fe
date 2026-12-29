import { describe, expect, it } from "vitest";
import SOURCE from "./Providers.tsx?raw";

// The notices' container as the app mounts it, read from its source: rendering the whole
// provider tree to inspect one prop would test everything but this.
const toaster = SOURCE.slice(SOURCE.indexOf("<Toaster"), SOURCE.indexOf("/>", SOURCE.indexOf("<Toaster")));

describe("the notices", () => {
  it("keeps the notice host above the header and below modal controls with adjustable phone and desktop offsets", () => {
    expect(SOURCE).toContain("data-notice-host");
    expect(toaster).toContain("!z-40");
    expect(toaster).toContain("var(--notice-top, 32px)");
    expect(toaster).toContain("var(--notice-top, 16px)");
    expect(toaster).toContain("closeButton");
  });

  it("stack in a corner rather than laying out in full over the trading form", () => {
    expect(toaster).toContain('position="top-right"');
    expect(toaster).not.toMatch(/\bexpand\b/);
  });
});

it("mounts the isolated wallet and sets the extension account namespace and prefix", () => {
  expect(SOURCE).toMatch(/<NetworkAccounts>/);
  expect(SOURCE).toMatch(/network=\{scopedKey\("polkadex"\)\}/);
  expect(SOURCE).toMatch(/ss58=\{activeNetwork.ss58\}/);
});
