/**
 * The copy checks (docs/PRODUCT.md P9, P10; docs/UX.md section 6).
 *
 * A rule that depends on a reviewer's memory has a half-life, so the reading
 * level is a test. Readability formulas are noisy on ten-word sentences full of
 * coin tickers, so this checks what they approximate, directly:
 *
 *   - at most 15 words in a sentence
 *   - no word over three syllables, apart from a short allow-list
 *   - on average at most 1.5 syllables a word in each string
 *   - none of the words the Simple view must not use (JARGON)
 *   - no promise the venue does not make (PROMISES)
 *
 * Coin tickers (two to six capitals), numbers and placeholders are left out of
 * the counts: a fifth grader reads "PDEX" as a name, not a word.
 *
 * Import-free.
 */

export const MAX_WORDS = 15;
export const MAX_AVERAGE_SYLLABLES = 1.5;

/** Words the Simple view never shows. docs/UX.md 6.1 says what to say instead. */
export const JARGON = [
  "market order", "limit order", "taker", "maker", "taker fee", "maker fee", "gtc", "ioc",
  "post-only", "post only", "open order", "resting", "unfilled", "fill", "filled", "executed", "execute",
  "settle", "partially", "deposit", "withdraw", "withdrawal", "claim", "payout", "credit",
  "extension", "signer", "sign", "signature", "approve", "extrinsic", "proxy", "account",
  "trading account", "session", "main account", "funding account", "slippage", "tolerance",
  "bps", "ledger", "block", "finality", "snapshot", "nonce", "liquidity", "order book",
  "spread", "depth", "venue",
  // Added in sprint 2 (review 2026-11-18, 3.3): the network's machinery is not
  // a beginner's word. "chain" also catches "on chain". A deck that must name
  // one of these says why in copy.test.ts (DECK_ALLOW), never by removing it here.
  "node", "chain", "sponsor",
];

/**
 * Words the Advanced view may use (docs/UX.md 6.1), and only the decks copy.test.ts names as
 * Advanced. A seasoned trader expects them, and each has a one-sentence tooltip in plain words.
 * Every one is also in JARGON, so the Simple view still never shows them. The Advanced form keeps
 * the plain words for everything else: an order trades, is done or part done, waits, is cancelled.
 *
 * The whole of the UX.md 6.1 list is here on purpose, before the Advanced form uses all of it
 * (stories C1 and C3): adding to it is a change to the plan of record, not to this file.
 */
export const ADVANCED_WORDS = [
  "maker", "taker", "maker fee", "taker fee", "limit order", "market order", "post only", "order book", "depth", "spread",
] as const;

/** Endings a jargon word may carry and still be the same word: "signed", "deposits", "claiming". */
const INFLECTIONS = "(?:s|es|ed|d|ing|er|ers|ment|ments)?";

/** Promises only the venue can make, and only in some states (P9). */
export const PROMISES = ["safe", "safely", "guaranteed", "guarantee", "instant", "instantly", "free", "risk-free", "no fees", "refundable"];

/** Longer words a ten-year-old reads anyway. */
export const LONG_WORDS_ALLOWED = new Set(["everything", "anything"]);

const TICKER = /^[A-Z][A-Z0-9]{1,5}$/;
const NUMBER = /^[\d.,%$]+$/;

/** A rough syllable count: groups of vowels, less a silent final e. Good enough to catch long words. */
export const syllables = (word: string): number => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
};

const words = (sentence: string): string[] =>
  sentence
    .split(/\s+/)
    .map((w) => w.replace(/^[^A-Za-z0-9$]+|[^A-Za-z0-9%]+$/g, ""))
    .filter(Boolean);

const countable = (w: string) => !TICKER.test(w) && !NUMBER.test(w);

const contains = (text: string, phrase: string, inflected = false) =>
  new RegExp(`(^|[^a-z])${phrase.replace(/[-]/g, "\\-")}${inflected ? INFLECTIONS : ""}([^a-z]|$)`, "i").test(text);

/**
 * Every problem with one user-facing string, as a sentence for the test report. Empty means it passes.
 *
 * `allow` skips named JARGON entries for one deck whose state needs them (a
 * recovery panel that must name the node it asked). It never skips the other
 * checks, and a word not in JARGON cannot be allowed into it.
 */
export const copyProblems = (text: string, allow: readonly string[] = []): string[] => {
  const problems: string[] = [];
  const sentences = text.split(/(?<=[.?!])\s+/).filter((s) => s.trim());
  for (const s of sentences) {
    const n = words(s).length;
    if (n > MAX_WORDS) problems.push(`${n} words, over ${MAX_WORDS}: "${s}"`);
  }
  const counted = words(text).filter(countable);
  for (const w of counted) {
    if (syllables(w) > 3 && !LONG_WORDS_ALLOWED.has(w.toLowerCase())) problems.push(`long word "${w}"`);
  }
  if (counted.length >= 4) {
    const average = counted.reduce((sum, w) => sum + syllables(w), 0) / counted.length;
    if (average > MAX_AVERAGE_SYLLABLES) problems.push(`hard to read: ${average.toFixed(2)} syllables a word`);
  }
  for (const j of JARGON) if (!allow.includes(j) && contains(text, j, true)) problems.push(`jargon "${j}"`);
  for (const p of PROMISES) if (contains(text, p)) problems.push(`promise "${p}"`);
  return problems;
};

/**
 * Every string a copy object can produce, calling each function with sample
 * values so the sentences around the placeholders are checked too.
 */
export const allStrings = (copy: Record<string, unknown>, sample = ["12.3", "PDEX", "99.80", "USDT"]): string[] =>
  Object.values(copy).flatMap((v): string[] => {
    if (typeof v === "string") return [v];
    if (typeof v === "function") return [String((v as (...a: string[]) => string)(...sample))];
    if (v && typeof v === "object") return allStrings(v as Record<string, unknown>, sample);
    return [];
  });
