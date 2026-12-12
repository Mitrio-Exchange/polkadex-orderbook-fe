/**
 * The name the Advanced view shows for each of its own concepts (docs/UX.md 2.3 and 6.1).
 *
 * Only the Advanced decks may import this (copy.test.ts checks it), and these words may use the
 * Advanced word list (ADVANCED_WORDS in check.ts). Concepts both views share stay in TERMS.
 */
export const ADVANCED_TERMS = {
  book: "Order book",
  /** A limit order that may only wait in the book, never trade at once. The venue calls it post_only. */
  postOnly: "Post only",
} as const;
