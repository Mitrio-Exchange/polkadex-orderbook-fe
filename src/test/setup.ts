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
  localStorage.clear();
  sessionStorage.clear();
});

// Unmount between tests. Without this, a component from a previous test is
// still in the document and queries match the WRONG element - the failure looks
// like a broken assertion rather than a dirty DOM.
afterEach(() => cleanup());
