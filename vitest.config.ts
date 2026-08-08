import { defineConfig, mergeConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

import viteConfig from "./vite.config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * One test runner.
 *
 * Before the 2026-08-07 fork this had to be two: the inherited suites were
 * jest, they lived in a vendored tree nobody was allowed to edit, and their
 * passing unmodified was the proof that the copy was faithful. The fork made
 * those 11 files MM's own, so the reason for a second runner disappeared with
 * the reason for the vendoring.
 *
 * They are written against `describe/it/expect`, which vitest provides under
 * `globals: true`, so they run as they are.
 *
 * Extending vite.config means tests resolve modules exactly as the app does -
 * the `@/`, `@orderbook/core` and `next/navigation` aliases, and the `define`
 * map for the 18 `process.env` keys core still reads. A separate resolver
 * config is how you get a suite that passes while the app is broken.
 */
export default mergeConfig(
  viteConfig({ mode: "test", command: "serve" }),
  defineConfig({
    test: {
      globals: true,
      // jsdom everywhere rather than per-file annotations: several inherited
      // tests touch localStorage indirectly, and the cost of jsdom on a suite
      // this size is not worth the bookkeeping.
      environment: "jsdom",
      include: ["src/**/*.test.{ts,tsx}"],
      // tsconfig excludes test files from the app typecheck, so they are only
      // type-checked here.
      typecheck: { enabled: false },
      setupFiles: [path.resolve(__dirname, "src/test/setup.ts")],
      restoreMocks: true,
      // A test that neither asserts nor fails is a test that passes for the
      // wrong reason.
      passWithNoTests: false,
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/core/graphql/**"],
      },
    },
  })
);
