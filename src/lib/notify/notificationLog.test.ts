import { SHELL } from "@/copy/shell";
import { describe, it, expect } from "vitest";

import {
  normaliseLog,
  dedupeLog,
  buildLog,
  unreadCount,
  badgeLabel,
  entryKey,
  relativeTime,
  DUPLICATE_WINDOW_MS,
  EMPTY_LOG_MESSAGE,
  type LogEntry,
} from "./notificationLog";

/*
 * This module exists because of three measured properties of the
 * store, not three suspicions. Each has a test below.
 *
 *   - one fill produced TWO identical entries, because the engine publishes to
 *     both the trade-address and main-address channels and the frontend
 *     subscribes to both (learnings 7.2d). Deduped at the source since
 *     2026-10-02; stored lists from before that still carry the pairs.
 *   - ids collide, because the store's id is
 *     `getTime().toString(36) + getUTCMilliseconds() * floor(random() * 100)`
 *     and that second term is 0 whenever random() < 0.01 or the millisecond
 *     field is 0
 *   - array order is unreliable, because the 16-entry cap shifts the wrong end
 */

const T = 1_758_470_000_000;

const raw = (over: Record<string, unknown> = {}) => ({
  id: "abc",
  date: T,
  message: "Order filled",
  description: "0.5 PDEX at 1.20 USDT",
  type: "Success",
  category: "General",
  active: true,
  ...over,
});

describe("normaliseLog", () => {
  it("reads a normal list", () => {
    const [entry] = normaliseLog([raw()]);
    expect(entry).toMatchObject({
      id: "abc",
      date: T,
      message: "Order filled",
      tone: "Success",
      active: true,
      count: 1,
    });
  });

  it("returns empty for anything that is not a list", () => {
    /*
      This comes out of the user's own localStorage, so it can be anything and
      there is no server to blame. The favourites list had the identical bug: a
      bare JSON.parse in a provider, so a corrupt value did not degrade a
      feature, it stopped the app rendering.
    */
    for (const value of [null, undefined, "[]", 42, {}, { 0: raw() }]) {
      expect(normaliseLog(value)).toEqual([]);
    }
  });

  it("skips junk entries instead of throwing on them", () => {
    const out = normaliseLog([null, "nope", 42, [], raw(), { message: "" }]);
    expect(out).toHaveLength(1);
    expect(out[0].message).toBe("Order filled");
  });

  it("drops an entry with nothing to say", () => {
    // A notification with no message is not a notification.
    expect(normaliseLog([raw({ message: "" })])).toEqual([]);
    expect(normaliseLog([raw({ message: "   " })])).toEqual([]);
    expect(normaliseLog([raw({ message: 42 })])).toEqual([]);
  });

  it("repairs an unusable date to 0 rather than NaN", () => {
    // NaN in a comparator makes a sort non-deterministic, which is a much worse
    // symptom than one row at the bottom.
    for (const date of [undefined, null, "nonsense", NaN]) {
      expect(normaliseLog([raw({ date })])[0].date).toBe(0);
    }
  });

  it("falls back to Information for an unknown tone", () => {
    expect(normaliseLog([raw({ type: "Catastrophe" })])[0].tone).toBe("Information");
    expect(normaliseLog([raw({ type: undefined })])[0].tone).toBe("Information");
  });

  it("treats anything but an explicit false as unread", () => {
    // Defaulting the other way would silently mark a corrupt entry as seen,
    // which is the one direction that loses information the user wanted.
    expect(normaliseLog([raw({ active: undefined })])[0].active).toBe(true);
    expect(normaliseLog([raw({ active: "no" })])[0].active).toBe(true);
    expect(normaliseLog([raw({ active: false })])[0].active).toBe(false);
  });

  it("drops an empty href rather than rendering a link to nowhere", () => {
    expect(normaliseLog([raw({ href: "" })])[0].href).toBeUndefined();
    expect(normaliseLog([raw({ href: "/markets" })])[0].href).toBe("/markets");
  });

  it("makes a link stored by an older version current, or drops it", () => {
    // Review of sprint 1: the panel links the stored href, and browsers keep
    // the dead ones the producers used to write.
    expect(normaliseLog([raw({ href: "/transfer/PDEX" })])[0].href).toBe("/wallet/transfer");
    expect(normaliseLog([raw({ href: "/history?tab=openOrders" })])[0].href).toBe("/wallet/activity?tab=open");
    expect(normaliseLog([raw({ href: "/rewards" })])[0].href).toBeUndefined();
  });
});

describe("dedupeLog collapses the two-channel duplicate", () => {
  it("collapses two identical events milliseconds apart", () => {
    /*
      THE DEFECT THIS EXISTS FOR. One fill, published to both channels, pushed
      twice with different ids. Without this the user sees every fill twice and
      the badge says 2.
    */
    const out = buildLog([raw({ id: "one", date: T }), raw({ id: "two", date: T + 12 })]);
    expect(out).toHaveLength(1);
    expect(out[0].count).toBe(2);
  });

  it("SHOWS the collapse rather than hiding it", () => {
    /*
      A fill that genuinely happened twice and a fill published twice look
      identical here, so collapsing silently would be a claim about how many
      times something happened. The count is surfaced so the user can see it.
    */
    const out = buildLog([raw({ date: T }), raw({ date: T + 5 }), raw({ date: T + 9 })]);
    expect(out[0].count).toBe(3);
  });

  it("keeps two events that are far enough apart", () => {
    // Two real fills of the same size at the same price are a thing that
            // happens. Beyond the window they stay separate.
    const out = buildLog([raw({ date: T }), raw({ date: T + DUPLICATE_WINDOW_MS + 1 })]);
    expect(out).toHaveLength(2);
  });

  it("does not collapse events that merely share a tone", () => {
    const out = buildLog([
      raw({ message: "Order filled", date: T }),
      raw({ message: "Order cancelled", date: T + 5 }),
    ]);
    expect(out).toHaveLength(2);
  });

  it("does not collapse on message alone when the detail differs", () => {
    // Two fills of the same order at different sizes are two events.
    const out = buildLog([
      raw({ description: "0.5 PDEX", date: T }),
      raw({ description: "1.5 PDEX", date: T + 5 }),
    ]);
    expect(out).toHaveLength(2);
  });

  it("stays unread if EITHER copy is unread", () => {
    // The user has not seen an event just because one of its two publications
    // was marked read.
    const out = buildLog([
      raw({ date: T, active: false }),
      raw({ date: T + 5, active: true }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].active).toBe(true);
  });

  it("orders newest first, whatever order the store was in", () => {
    /*
      The store's 16-entry cap calls shift() on a newest-first array, so it
      evicts the SECOND-NEWEST and the array order stops meaning anything.
      Sorting by date is what makes the surviving entries presentable.
    */
    const out = buildLog([
      raw({ message: "old", date: T - 5000 }),
      raw({ message: "newest", date: T }),
      raw({ message: "middle", date: T - 3000 }),
    ]);
    expect(out.map((e) => e.message)).toEqual(["newest", "middle", "old"]);
  });

  it("does not mutate its input", () => {
    // The caller holds this in provider state; mutating would change the list
    // without a re-render.
    const entries = normaliseLog([raw({ date: T }), raw({ date: T + 5 })]);
    const before = JSON.stringify(entries);
    dedupeLog(entries);
    expect(JSON.stringify(entries)).toBe(before);
  });
});

describe("unreadCount and badgeLabel", () => {
  const entry = (active: boolean, date: number): LogEntry => ({
    id: "x",
    date,
    message: `m${date}`,
    description: "",
    tone: "Information",
    active,
    count: 1,
  });

  it("counts collapsed entries, not raw pushes", () => {
    // A badge reading 2 when there is one event is how people learn to ignore
    // a badge.
    const out = buildLog([raw({ date: T }), raw({ date: T + 5 })]);
    expect(unreadCount(out)).toBe(1);
  });

  it("ignores read entries", () => {
    expect(unreadCount([entry(true, 1), entry(false, 2), entry(true, 3)])).toBe(2);
  });

  it("shows no badge at zero, rather than a zero", () => {
    // A badge reading 0 is a decoration that says nothing.
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(-1)).toBeNull();
    expect(badgeLabel(NaN)).toBeNull();
  });

  it("caps the label so a header badge cannot break the layout", () => {
    expect(badgeLabel(1)).toBe("1");
    expect(badgeLabel(9)).toBe("9");
    expect(badgeLabel(10)).toBe("9+");
    expect(badgeLabel(500)).toBe("9+");
  });
});

describe("entryKey", () => {
  it("is unique even when the store hands out the SAME id twice", () => {
    /*
      Measured, not assumed: the store's id expression produced 5,863 distinct
      values in 200,000 calls, and two entries in the same millisecond collide
      outright whenever the random factor or the millisecond field is 0.
      Duplicate React keys reorder rows wrongly on update.
    */
    const a: LogEntry = {
      id: "same", date: T, message: "a", description: "", tone: "Success", active: true, count: 1,
    };
    const b: LogEntry = { ...a, message: "b" };
    expect(entryKey(a, 0)).not.toBe(entryKey(b, 1));
  });

  it("is stable for the same row in the same list", () => {
    const a: LogEntry = {
      id: "x", date: T, message: "a", description: "", tone: "Success", active: true, count: 1,
    };
    expect(entryKey(a, 3)).toBe(entryKey(a, 3));
  });

  it("copes with a missing id", () => {
    const a: LogEntry = {
      id: "", date: T, message: "a", description: "", tone: "Success", active: true, count: 1,
    };
    expect(entryKey(a, 0)).toContain("anon");
  });
});

describe("relativeTime", () => {
  it("says the obvious things", () => {
    expect(relativeTime(T, T)).toBe(SHELL.noticeJustNow);
    expect(relativeTime(T - 59_000, T)).toBe("Just now");
    expect(relativeTime(T - 60_000, T)).toBe("1 min ago");
    expect(relativeTime(T - 3_599_000, T)).toBe("59 min ago");
    expect(relativeTime(T - 3_600_000, T)).toBe("1 hour ago");
    expect(relativeTime(T - 7_200_000, T)).toBe("2 hours ago");
    expect(relativeTime(T - 86_399_000, T)).toBe("23 hours ago");
    expect(relativeTime(T - 86_400_000, T)).toBe("1 day ago");
    expect(relativeTime(T - 172_800_000, T)).toBe("2 days ago");
  });

  it("reads each of them from the deck", () => {
    expect(relativeTime(T - 5 * 60_000, T)).toBe(SHELL.noticeMinutesAgo(5));
    expect(relativeTime(T - 5 * 3_600_000, T)).toBe(SHELL.noticeHoursAgo(5));
    expect(relativeTime(T - 5 * 86_400_000, T)).toBe(SHELL.noticeDaysAgo(5));
  });

  it("returns NULL rather than guessing when the date did not survive", () => {
    /*
      Learnings 1.4. An entry whose timestamp was lost gets no time at all.
      Printing "just now" for the epoch, or for last week, is the "unknown
      rendered as a value" defect - and here it would be a claim about when
      someone's order filled.
    */
    expect(relativeTime(0, T)).toBeNull();
    expect(relativeTime(NaN, T)).toBeNull();
    expect(relativeTime(-1, T)).toBeNull();
  });

  it("tolerates small clock skew but not a date from the future", () => {
    // The engine and the browser disagree by a second or two routinely.
    expect(relativeTime(T + 5_000, T)).toBe(SHELL.noticeJustNow);
    expect(relativeTime(T + 600_000, T)).toBeNull();
  });
});

describe("the empty state", () => {
  it("names the reason, not just the absence", () => {
    // Learnings 5.3. "No notifications" leaves someone who expected a fill
    // notice unable to tell a broken feature from a fill that never happened.
    expect(EMPTY_LOG_MESSAGE).toMatch(/trades and transfers/i);
    expect(EMPTY_LOG_MESSAGE).toMatch(/another tab/i);
    expect(EMPTY_LOG_MESSAGE).toBe(SHELL.noNotices);
  });
});

it("retains the source positions of exactly the entries represented by each row", () => {
  const rows = buildLog([
    null,
    raw({ date: T - DUPLICATE_WINDOW_MS - 1, id: "older" }),
    raw({ date: T - DUPLICATE_WINDOW_MS, id: "edge" }),
    raw({ date: T, id: "latest" }),
    raw({ date: T - 5, id: "other", message: "Different event" }),
    raw({ date: T - 30, id: "latest", active: false }),
  ]);
  expect(rows).toMatchObject([
    { id: "latest", count: 3, sourceIndexes: [3, 5, 2] },
    { id: "other", count: 1, sourceIndexes: [4] },
    { id: "older", count: 1, sourceIndexes: [1] },
  ]);
});
