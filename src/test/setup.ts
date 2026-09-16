/*
 * NOTE ON THE BLAST RADIUS OF THIS FILE
 *
 * setup.ts runs before EVERY test file, so anything that fails to import here
 * fails all of them. A missing peer dependency (@testing-library/dom, which
 * @testing-library/react declares as a peer and yarn therefore did not install)
 * took all 22 suites down at once - including seventeen that are pure logic and
 * never touch the DOM.
 *
 * That is worth knowing before adding anything else here: a global setup is a
 * single point of failure for the whole suite, so it should contain only things
 * every test genuinely needs.
 */
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";

/*
 * WHY THESE HOOKS CHECK FOR A DOM THEY ALMOST CERTAINLY HAVE.
 *
 * Every test file today runs in jsdom, per vitest.config.ts, so `hasDom` is
 * true every time. The guard is here because a file can opt out with
 * `@vitest-environment node`, and setup.ts still runs for it - where there is
 * no localStorage, no sessionStorage and no document to clean up.
 *
 * That is not hypothetical. A source-level test briefly declared node to get at
 * `readFileSync`, and unguarded hooks here would have failed it for a reason
 * having nothing to do with what it asserts. It now reads its source through
 * Vite's `?raw` instead and needs no special environment, so nothing currently
 * depends on this - but the cost of keeping it is two comparisons, and the cost
 * of omitting it is the single point of failure the note above warns about:
 * a global assumption here fails files that never asked for it, and the failure
 * looks like the test's fault rather than the setup's.
 */
const hasDom = typeof window !== "undefined" && typeof document !== "undefined";

/**
 * Test setup.
 *
 * Deliberately thin. Every global stub added here is a difference between the
 * environment tests run in and the one users run in, and those differences are
 * where a green suite stops meaning anything.
 */

// jsdom has localStorage, but it persists across files in the same worker.
// Several inherited tests read notification state from it, and a value left
// behind by one file makes another pass or fail depending on execution order -
// the worst kind of flake, because it is invisible when a file is run alone.
beforeEach(() => {
  if (!hasDom) return;
  localStorage.clear();
  sessionStorage.clear();
});

// Unmount between tests. Without this, a component from a previous test is
// still in the document and queries match the WRONG element - the failure looks
// like a broken assertion rather than a dirty DOM.
afterEach(() => {
  if (hasDom) cleanup();
});
