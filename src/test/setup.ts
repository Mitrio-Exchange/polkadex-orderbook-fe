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
 * THE SUITE IS NOT ALL ONE ENVIRONMENT ANY MORE.
 *
 * vitest.config.ts sets jsdom for everything, but a source-level test - one that
 * reads the repo's own files to assert something about the SHAPE of the code -
 * needs node, and declares it with `@vitest-environment node`. setup.ts still
 * runs for those files, and in node there is no localStorage, no sessionStorage
 * and no document to clean up.
 *
 * So the hooks below check before they reach. This is exactly the single point
 * of failure the note above warns about: an unguarded global assumption here
 * fails files that never asked for it, and the failure looks like the test's
 * fault rather than the setup's.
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
