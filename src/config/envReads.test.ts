import { describe, it, expect } from "vitest";

import { APP_ENV_KEYS, CORE_ENV_KEYS } from "./envKeys";

/*
 * A SOURCE-LEVEL TEST, BECAUSE THIS DEFECT HAS NO RUNTIME SYMPTOM.
 *
 * Code that reads `import.meta.env.VITE_X` for an X the allowlist does not
 * declare gets `undefined`, silently, in every build - and the feature it
 * configures quietly takes its "not configured" branch. It has happened twice:
 *
 *   - the maintenance switch (MAINTENACE_MODE) was declared and read by NOTHING
 *   - the bridge read VITE_WALLETCONNECT_PROJECT_ID, which nothing injects, so
 *     bridge execution was off on every deploy while .env held a valid id
 *
 * This asserts the second direction: every read names a declared key. Vite's
 * glob reads the same files the bundler does, as raw text.
 */

const SOURCES = import.meta.glob("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** Vite's own built-ins, always present. */
const VITE_BUILTINS = new Set(["DEV", "PROD", "MODE", "SSR", "BASE_URL"]);

const declared = new Set([...CORE_ENV_KEYS, ...APP_ENV_KEYS].map((k) => k.name));

/**
 * Real reads only: skip tests (they may deliberately name absent keys), the
 * vendored core (it reads the runtime store, not import.meta.env), and comment
 * lines, where a key is often named as an example.
 */
const reads = (): { key: string; file: string }[] => {
  const out: { key: string; file: string }[] = [];
  for (const [file, text] of Object.entries(SOURCES)) {
    if (/\.test\.tsx?$/.test(file) || file.startsWith("/src/core/")) continue;
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (t.startsWith("*") || t.startsWith("//") || t.startsWith("/*")) continue;
      // `env.VITE_X` and `env["VITE_X"]`, not only the literal
      // `import.meta.env.VITE_X`. The bridge bug read the key through a cast -
      // `(import.meta as unknown as {...}).env.VITE_...` - and the first version
      // of this pattern could not see it: it passed on the exact file it was
      // written to catch.
      for (const m of line.matchAll(/\benv(?:\.|\[["'])VITE_([A-Z0-9_]+)/g)) {
        out.push({ key: m[1], file });
      }
    }
  }
  return out;
};

describe("every env read names a key the build injects", () => {
  it("found reads to check, so this cannot pass vacuously", () => {
    // If the glob or the pattern broke, every assertion below would pass over
    // an empty list.
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    expect(reads().length).toBeGreaterThan(10);
  });

  it("has no read of an undeclared key", () => {
    const undeclared = reads()
      .filter((r) => !declared.has(r.key) && !VITE_BUILTINS.has(r.key))
      .map((r) => `VITE_${r.key} in ${r.file}`);
    expect(undeclared).toEqual([]);
  });

  it("reads the bridge project id under the name the allowlist declares", () => {
    // The specific regression, named so a revert says what it broke.
    const wagmi = SOURCES["/src/config/wagmi.ts"];
    expect(wagmi).toContain("import.meta.env.VITE_PROJECT_ID");
    expect(wagmi).not.toContain("VITE_WALLETCONNECT_PROJECT_ID");
  });
});
