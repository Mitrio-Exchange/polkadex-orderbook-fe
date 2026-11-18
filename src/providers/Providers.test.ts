import { describe, expect, it } from "vitest";
import SOURCE from "./Providers.tsx?raw";

// The notices' container as the app mounts it, read from its source: rendering the whole
// provider tree to inspect one prop would test everything but this.
const toaster = SOURCE.slice(SOURCE.indexOf("<Toaster"), SOURCE.indexOf("/>", SOURCE.indexOf("<Toaster")));

describe("the notices", () => {
  it("stack in a corner rather than laying out in full over the trading form", () => {
    expect(toaster).toContain('position="top-right"');
    expect(toaster).not.toMatch(/\bexpand\b/);
  });
});
