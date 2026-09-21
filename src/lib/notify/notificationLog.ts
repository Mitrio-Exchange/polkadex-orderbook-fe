/**
 * The notification list, made presentable.
 *
 * WHY A DISPLAY LAYER AT ALL, RATHER THAN RENDERING THE STORE DIRECTLY.
 *
 * The store lives in the vendored core (`core/providers/public/settings`), which
 * is a mechanical copy of OFE and must not be hand-edited. It works, it
 * persists, and it is already fed by the subscription provider - which is why
 * E12-S7 is a UI story at all. But it has three properties the UI has to cope
 * with, and all three were measured rather than assumed:
 *
 * 1. DUPLICATES ARE GUARANTEED, NOT OCCASIONAL. Learnings 7.2d: the engine
 *    publishes every order event to BOTH the trade-address and main-address
 *    channels, and the frontend subscribes to both. `onPushNotification` does
 *    no deduplication, so one fill produces two identical entries. The toast
 *    layer was fixed by deduping on order STATE rather than on channel, and the
 *    same reasoning applies here: gating on which subscription delivered it
 *    would silence users who only have the main-address subscription.
 *
 * 2. IDS COLLIDE. The store's id is
 *    `getTime().toString(36) + getUTCMilliseconds() * floor(random() * 100)`.
 *    The second term is 0 whenever `random() < 0.01` OR the millisecond field is
 *    0, so two entries created in the same millisecond collide outright. A tight
 *    loop of 200,000 produced 5,863 distinct ids. Since ids are the dismissal
 *    key, a collision means dismissing one dismisses both - and React gets
 *    duplicate keys. So keys are made here instead.
 *
 * 3. THE ORDER IS UNRELIABLE. The 16-entry cap calls `shift()` on a
 *    newest-first array, which evicts the SECOND-NEWEST. After twenty pushes the
 *    list is "the newest, plus the fifteen oldest ever", with everything in
 *    between destroyed. This layer cannot recover the lost entries; it can sort
 *    by date so what survives is at least presented truthfully.
 *
 * Both 2 and 3 are written up in docs/KNOWN-ISSUES.md for the next core sync.
 *
 * Import-free.
 */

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
export const normaliseLog = (raw: unknown): LogEntry[] => {
  if (!Array.isArray(raw)) return [];

  const out: LogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const n = item as RawNotification;

    const message = str(n.message);
    if (!message) continue;

    const dateValue = typeof n.date === "number" ? n.date : Number(n.date);
    const tone = TONES.includes(n.type as LogTone) ? (n.type as LogTone) : "Information";

    out.push({
      id: str(n.id),
      // A missing or unparseable date sorts last rather than throwing the sort.
      date: Number.isFinite(dateValue) ? dateValue : 0,
      message,
      description: str(n.description),
      tone,
      // Unread unless explicitly read. Defaulting the other way would silently
      // mark a corrupt entry as seen.
      active: n.active !== false,
      href: str(n.href) || undefined,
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
export const dedupeLog = (entries: LogEntry[]): LogEntry[] => {
  const sorted = [...entries].sort((a, b) => b.date - a.date);
  const out: LogEntry[] = [];

  for (const entry of sorted) {
    const twin = out.find(
      (seen) =>
        seen.message === entry.message &&
        seen.description === entry.description &&
        seen.tone === entry.tone &&
        Math.abs(seen.date - entry.date) <= DUPLICATE_WINDOW_MS
    );
    if (twin) {
      twin.count += 1;
      // An unread copy makes the pair unread: the user has not seen this event
      // just because one of its two publications was marked read.
      twin.active = twin.active || entry.active;
      continue;
    }
    out.push({ ...entry });
  }
  return out;
};

/** Read, normalise and collapse in one step. What the UI renders. */
export const buildLog = (raw: unknown): LogEntry[] => dedupeLog(normaliseLog(raw));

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
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

/**
 * What the panel says when there is nothing in it.
 *
 * Learnings 5.3: an empty state names the reason. "No notifications" alone
 * leaves a user who expected a fill notice wondering whether the feature is
 * broken or the fill never happened - and those need different responses.
 */
export const EMPTY_LOG_MESSAGE =
  "Nothing yet. Fills, cancellations and completed transfers appear here, so " +
  "anything that happens while you are on another tab is still here when you " +
  "come back.";
