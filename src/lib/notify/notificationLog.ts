/**
 * The notification list, made presentable.
 *
 * WHY A DISPLAY LAYER AT ALL, RATHER THAN RENDERING THE STORE DIRECTLY.
 *
 * The store (`core/providers/public/settings`) works, persists, and is already
 * fed by the subscription provider - which is why E12-S7 was a UI story. When
 * this file was written it had three measured defects, and the store was wrongly
 * believed to be off limits, so all three were handled here. Two have since been
 * fixed at the source (2026-10-02, `notificationStore.ts`), once FORK.md was read:
 * `src/core` is MM's own code. What this layer still does, and why:
 *
 * 1. DUPLICATES USED TO BE GUARANTEED. Learnings 7.2d: the engine publishes
 *    every order event to BOTH the trade-address and main-address channels,
 *    and the frontend subscribes to both, so one fill was pushed twice. Since
 *    2026-10-02 the subscription provider dedupes order notices at the source
 *    (`noticeDedupe.ts`). Still collapsed here, because browsers keep lists
 *    stored before that fix, and any future producer could double-push.
 *
 * 2. IDS USED TO COLLIDE. The store now issues unique ids. Keys are still built
 *    here from id, date and index, because browsers keep lists written by older
 *    versions, whose ids can repeat.
 *
 * 3. ORDER USED TO BE UNRELIABLE. The store's cap evicted the second-newest; it
 *    now keeps the newest sixteen. Sorting by date here is still right for the
 *    same reason as 2: stored lists from before the fix.
 *
 * Imports only the route modules (lib/routes) and the copy deck.
 */

import { SHELL } from "@/copy/shell";
import { notificationHref } from "@/lib/routes/notificationHref";

export type RawNotification = {
  id?: unknown;
  date?: unknown;
  message?: unknown;
  description?: unknown;
  type?: unknown;
  category?: unknown;
  active?: unknown;
  href?: unknown;
};

/** The five kinds core emits. Anything else is shown as information. */
export type LogTone = "Error" | "Information" | "Success" | "Loading" | "Attention";

const TONES: readonly LogTone[] = [
  "Error",
  "Information",
  "Success",
  "Loading",
  "Attention",
];

export type LogEntry = {
  id: string;
  /** Epoch millis. Never NaN. */
  date: number;
  message: string;
  description: string;
  tone: LogTone;
  /** Unread. */
  active: boolean;
  href?: string;
  /**
   * How many identical events were collapsed into this one, including itself.
   *
   * Surfaced rather than hidden. A fill that genuinely happened twice and a
   * fill that was published twice look the same to this layer, so collapsing
   * silently would be a claim about how many times something happened. Showing
   * "x2" lets the user see the collapse and lets a real double-fill still be
   * visible. Learnings 1.4: say what is known.
   */
  count: number;
};

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

// Remember positions before dropping junk or sorting. Older lists can reuse
// the same ID for different events, even at the same millisecond.
type SourceEntry = LogEntry & { sourceIndex: number };
export type LogGroup = LogEntry & { sourceIndexes: number[] };

/**
 * Turn whatever is in storage into entries, dropping nothing usable.
 *
 * THE INPUT IS THE USER'S OWN localStorage, so it can be anything and there is
 * no server to blame. The favourites list had exactly this bug: a bare
 * JSON.parse inside a provider, so a corrupt value did not degrade a feature,
 * it stopped the app rendering - with the bad data sitting in the one place the
 * user cannot reach without the app.
 *
 * An entry with no message is dropped, because a notification with nothing to
 * say is not one. Everything else is repaired rather than discarded.
 */
export const normaliseLog = (raw: unknown): SourceEntry[] => {
  if (!Array.isArray(raw)) return [];

  const out: SourceEntry[] = [];
  for (const [sourceIndex, item] of raw.entries()) {
    if (!item || typeof item !== "object") continue;
    const n = item as RawNotification;

    const message = str(n.message);
    if (!message) continue;

    const dateValue = typeof n.date === "number" ? n.date : Number(n.date);
    const tone = TONES.includes(n.type as LogTone) ? (n.type as LogTone) : "Information";

    out.push({
      sourceIndex,
      id: str(n.id),
      // A missing or unparseable date sorts last rather than throwing the sort.
      date: Number.isFinite(dateValue) ? dateValue : 0,
      message,
      description: str(n.description),
      tone,
      // Unread unless explicitly read. Defaulting the other way would silently
      // mark a corrupt entry as seen.
      active: n.active !== false,
      // Stored links outlive route changes; see lib/routes/notificationHref.ts.
      href: notificationHref(n.href),
      count: 1,
    });
  }
  return out;
};

/**
 * How close together two identical events must be to count as one publication.
 *
 * The two channels deliver within milliseconds of each other. Two seconds is
 * generous enough to survive a slow tab and far short of any interval in which
 * a user would place the same order twice with the same fill quantity.
 */
export const DUPLICATE_WINDOW_MS = 2000;

/**
 * Collapse the two-channel duplicates, newest first.
 *
 * KEYED ON CONTENT, NOT ON CHANNEL OR ID. Id is useless here - the duplicates
 * have different ids, being separate pushes - and channel is not recorded. What
 * is identical is the message, the description and the tone, which together are
 * the event's state as far as this layer can see it. That is the same choice the
 * toast fix made: dedupe on state, since gating on subscription would silence
 * anyone who only has one of the two.
 */
export const dedupeLog = (entries: SourceEntry[]): LogGroup[] => {
  const sorted = [...entries].sort((a, b) => b.date - a.date);
  const out: LogGroup[] = [];

  for (const { sourceIndex, ...entry } of sorted) {
    const twin = out.find(
      (seen) =>
        seen.message === entry.message &&
        seen.description === entry.description &&
        seen.tone === entry.tone &&
        Math.abs(seen.date - entry.date) <= DUPLICATE_WINDOW_MS
    );
    if (twin) {
      twin.sourceIndexes.push(sourceIndex);
      twin.count += 1;
      // An unread copy makes the pair unread: the user has not seen this event
      // just because one of its two publications was marked read.
      twin.active = twin.active || entry.active;
      continue;
    }
    out.push({ ...entry, sourceIndexes: [sourceIndex] });
  }
  return out;
};

/** Read, normalise and collapse in one step. What the UI renders. */
export const buildLog = (raw: unknown): LogGroup[] => dedupeLog(normaliseLog(raw));

/**
 * The badge number.
 *
 * Counts collapsed entries, not raw pushes, so a single fill published twice
 * reads as one thing to look at. A badge that says 2 when there is one event is
 * how people learn to ignore a badge.
 */
export const unreadCount = (entries: LogEntry[]): number =>
  entries.filter((e) => e.active).length;

/**
 * The badge label, capped.
 *
 * The store holds at most 16, so "9+" is reached rarely - but a three-digit
 * number in a header badge breaks the layout, and the exact count stops being
 * information long before that.
 */
export const badgeLabel = (count: number): string | null => {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 9 ? "9+" : String(count);
};

/**
 * A React key that survives the store's id collisions.
 *
 * Index alone would remount every row whenever one is dismissed. Id alone
 * duplicates, which React warns about and which makes list updates reorder
 * wrongly. Both together are unique as long as the array is stable within a
 * render, which it is.
 */
export const entryKey = (entry: LogEntry, index: number): string =>
  `${entry.id || "anon"}:${entry.date}:${index}`;

/**
 * Elapsed time, in words, or null when the timestamp is unusable.
 *
 * NULL RATHER THAN A GUESS. An entry whose date did not survive storage gets no
 * time at all, which is honest. Printing "just now" for a notification from
 * last week, or the epoch, is the "unknown rendered as a value" defect.
 */
export const relativeTime = (date: number, now: number = Date.now()): string | null => {
  if (!Number.isFinite(date) || date <= 0) return null;
  const seconds = Math.floor((now - date) / 1000);
  // A small negative is clock skew between the engine and the browser, not a
  // notification from the future.
  if (seconds < -60) return null;
  if (seconds < 60) return SHELL.noticeJustNow;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return SHELL.noticeMinutesAgo(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return SHELL.noticeHoursAgo(hours);
  const days = Math.floor(hours / 24);
  return SHELL.noticeDaysAgo(days);
};

/**
 * What the panel says when there is nothing in it.
 *
 * Learnings 5.3: an empty state names the reason. "No notifications" alone
 * leaves a user who expected a fill notice wondering whether the feature is
 * broken or the fill never happened - and those need different responses.
 */
export const EMPTY_LOG_MESSAGE = SHELL.noNotices;
