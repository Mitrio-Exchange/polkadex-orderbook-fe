/**
 * The notification store's three decisions, fixed at the source.
 *
 * These were written up on 2026-09-21 as "defects in the vendored store, for
 * the next core sync" and worked around in the display layer, on the belief
 * that src/core could not be edited. It can: MM forked the data layer on
 * 2026-08-07 (FORK.md), and the comment that said otherwise was stale. So they
 * are fixed here, where the data is made. Reproductions are in
 * docs/KNOWN-ISSUES.md.
 *
 * Import-free.
 */

/** How many notifications the browser keeps. */
export const NOTIFICATION_CAP = 16;

/**
 * Add one notification and keep the newest `cap`.
 *
 * WAS: `if (prev.length >= 16) prev.shift(); [next, ...prev]`. The list is
 * stored newest first, so `shift()` dropped the most recent of the OLD entries.
 * After twenty pushes the list was "the newest plus the fifteen oldest ever",
 * with everything in between destroyed, and it looked full and orderly the
 * whole time. It also only trimmed one entry, so a list already over the cap
 * (from that bug, or from another version of the app) stayed over it forever.
 *
 * Slicing the newest `cap` is correct on any input.
 */
export const withPushed = <N>(prev: readonly N[], next: N, cap: number = NOTIFICATION_CAP): N[] =>
  [next, ...prev].slice(0, Math.max(1, cap));

let fallbackCounter = 0;

/**
 * A notification id that is actually unique.
 *
 * WAS: `getTime().toString(36) + getUTCMilliseconds() * floor(random() * 100)`.
 * The second term is 0 whenever random() < 0.01 OR the millisecond field is 0,
 * so two pushes in the same millisecond collided - and the engine publishes
 * every order event on two channels, so same-millisecond pushes are the normal
 * case. 200,000 calls produced 5,863 distinct ids. Ids are the dismissal key,
 * so a collision dismissed two notifications at once.
 *
 * `crypto.randomUUID` where the browser offers it (every secure context, which
 * includes localhost); otherwise a per-session counter makes the id unique
 * without relying on randomness at all.
 */
export const newNotificationId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  fallbackCounter += 1;
  return `${Date.now().toString(36)}-${fallbackCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
};

/**
 * Parse the stored list without ever throwing.
 *
 * WAS: a bare `JSON.parse(localStorage.getItem(...)) || []` inside the settings
 * provider. A corrupt value - a tab closed mid-write, or a hand edit - threw
 * during provider setup, so the failure was not "notifications are empty", it
 * was the app not rendering, with the bad data sitting in the one place the
 * user cannot reach without the app. The favourites list had the same defect.
 *
 * Anything that is not an array is an empty list. Entries are left for
 * `pruneStoredNotifications` and the display layer to validate.
 */
export const parseStoredList = (raw: string | null | undefined): unknown[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
