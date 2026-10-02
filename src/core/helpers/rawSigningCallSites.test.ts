import { describe, it, expect } from "vitest";

/*
 * Every raw signature in the app goes through signRawOrThrow.
 *
 * The unit tests in rawSigningPayload.test.ts prove the helper is right. They
 * cannot prove anyone calls it: the original defect was four call sites that
 * each wrote their own `signer.signRaw({ address, data })` literal and all four
 * forgot `type: "bytes"`, which Enkrypt rejects. This scans the source so a
 * fifth literal fails here instead of in a user's wallet.
 */
const SOURCES = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
});

const HELPER = "/src/core/helpers/rawSigningPayload.ts";
const isTest = (path: string) => /\.test\.tsx?$/.test(path);

describe("raw signing call sites", () => {
  it("scans a real number of files", () => {
    // A glob that matched nothing would make the next test pass vacuously.
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(SOURCES[HELPER]).toContain("signRaw(");
  });

  it("calls signRaw only inside the helper", () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => path !== HELPER && !isTest(path))
      // ANY reference, not a call pattern. The first version matched
      // `.signRaw(` and `.signRaw?.(` and passed a planted `signer.signRaw!(`;
      // a destructure or a bracket access would have slipped past too.
      .filter(([, src]) => /\bsignRaw\b/.test(src))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
