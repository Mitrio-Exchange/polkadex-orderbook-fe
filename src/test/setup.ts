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
