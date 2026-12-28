import { describe, it, expect, vi, afterEach } from "vitest";

import { NOTIFICATION_PUSH } from "./constants";
import { notificationKey, getNotifications, setRemoteAnnouncements } from "./helpers";
import { initialState, settingReducer } from "./reducer";
import {
  NOTIFICATION_CAP,
  withPushed,
  newNotificationId,
  parseStoredList,
} from "./notificationStore";

/*
 * Three defects in the notification store, reproduced 2026-09-21 and fixed at
 * the source on 2026-10-02. The reducer tests drive the REAL reducer through
 * localStorage, because the display-layer workaround that preceded this fix had
 * passing tests while the store underneath kept destroying history.
 */

const payload = (message: string) => ({
  type: "Success" as const,
  message,
  description: `${message} detail`,
  category: "General" as const,
});

const push = (state: typeof initialState, message: string) =>
  settingReducer(state, { type: NOTIFICATION_PUSH, payload: payload(message) } as never);

afterEach(() => vi.restoreAllMocks());

describe("withPushed keeps the newest, not the newest plus the oldest", () => {
  it("after twenty pushes keeps n20..n5", () => {
    /*
      THE OLD BEHAVIOUR, measured: n20, n15, n14, ..., n1. Everything from n16
      to n19 was destroyed, and the list still looked full and ordered.
    */
    let list: string[] = [];
    for (let i = 1; i <= 20; i++) list = withPushed(list, `n${i}`);
    expect(list).toHaveLength(NOTIFICATION_CAP);
    expect(list[0]).toBe("n20");
    expect(list[1]).toBe("n19");
    expect(list.at(-1)).toBe("n5");
  });

  it("trims a stored list that is already over the cap", () => {
    // The old code trimmed one entry per push, so an oversized list never shrank.
    const oversized = Array.from({ length: 30 }, (_, i) => `old${i}`);
    expect(withPushed(oversized, "new")).toHaveLength(NOTIFICATION_CAP);
  });

  it("never mutates its input", () => {
    const prev = ["a", "b"];
    withPushed(prev, "c");
    expect(prev).toEqual(["a", "b"]);
  });
});

describe("newNotificationId is unique, including in one millisecond", () => {
  it("gives 10,000 distinct ids with the clock frozen", () => {
    /*
      The old expression produced 5,863 distinct ids in 200,000 calls. Same-
      millisecond pushes are the NORMAL case: the engine publishes every order
      event on two channels.
    */
    vi.spyOn(Date, "now").mockReturnValue(1_758_470_400_000);
    const ids = new Set(Array.from({ length: 10_000 }, newNotificationId));
    expect(ids.size).toBe(10_000);
  });

  it("stays unique without crypto.randomUUID, through the counter", () => {
    vi.stubGlobal("crypto", {});
    vi.spyOn(Date, "now").mockReturnValue(1_758_470_400_000);
    vi.spyOn(Math, "random").mockReturnValue(0); // the value that broke the old id
    const ids = new Set(Array.from({ length: 1_000 }, newNotificationId));
    expect(ids.size).toBe(1_000);
    vi.unstubAllGlobals();
  });
});

describe("parseStoredList never throws", () => {
  it("returns empty for corrupt or wrong-shaped storage", () => {
    for (const raw of [null, undefined, "", "{not json", '"a string"', "42", "null", '{"a":1}']) {
      expect(() => parseStoredList(raw)).not.toThrow();
      expect(parseStoredList(raw)).toEqual([]);
    }
  });

  it("passes a real list through", () => {
    expect(parseStoredList('[{"id":"x"}]')).toEqual([{ id: "x" }]);
  });
});

describe("the real reducer", () => {
  it("keeps the newest sixteen pushes, in order", () => {
    localStorage.clear();
    let state = initialState;
    for (let i = 1; i <= 20; i++) state = push(state, `n${i}`);
    const messages = state.notifications.map((n) => n.message);
    expect(messages).toHaveLength(NOTIFICATION_CAP);
    expect(messages.slice(0, 3)).toEqual(["n20", "n19", "n18"]);
    expect(messages).not.toContain("n1");
  });

  it("gives two same-millisecond pushes different ids", () => {
    /*
      The whole clock is frozen, not just Date.now: the old id read
      `new Date()`, and the first version of this test mocked only `Date.now`,
      so it never created the collision and passed against the broken reducer.
      random() = 0.001 makes floor(random() * 100) zero, the old failure case.
    */
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"], now: 1_758_470_400_123 });
    vi.spyOn(Math, "random").mockReturnValue(0.001);
    let state = initialState;
    state = push(state, "first");
    state = push(state, "second");
    vi.useRealTimers();
    const [a, b] = state.notifications;
    expect(a.id).not.toBe(b.id);
  });

  it("survives corrupt storage instead of taking the app down", () => {
    /*
      A bare JSON.parse here threw during provider setup, so a tab closed
      mid-write could leave the app unable to render at all.
    */
    for (const raw of ["{not json", '"a string"', "[null, 42, \"x\"]"]) {
      localStorage.setItem(notificationKey(""), raw);
      expect(() => getNotifications()).not.toThrow();
      expect(() => push(initialState, "after corruption")).not.toThrow();
    }
  });
});

it.each([
  "This send was undone. The coins are back in Ready to trade.",
  "Time to collect has run out. We do not know if the coins are back in your funds.",
])("corrects the saved expiry notice on reload and preserves unrelated entries and read state (%s)", old => {
  const account = "expiry-reader";
  const expected = "Time to collect has run out. The coins go back to your balance on the exchange. Check Funds.";
  const original = { id: "old-send", message: "Send to wallet: 2 VQ", description: old, category: "General",
    type: "Information", active: false, date: 200, href: "/wallet/activity?tab=withdrawals" };
  const other = { ...original, id: "other", description: "Some calls went through.", active: true, date: 190 };
  const elsewhere = { ...original, id: "elsewhere", href: "/wallet/activity?tab=deposits", date: 180 };
  const announcement = { ...original, id: "notice-for-everyone", category: "Announcements" as const, type: "Information" as const, date: 170 };
  const key = notificationKey(account);
  setRemoteAnnouncements([announcement]);
  localStorage.setItem(key, JSON.stringify([original, other, elsewhere, announcement]));
  try {
    for (let reload = 0; reload < 2; reload++) {
      const records = getNotifications(account);
      expect(records.filter(row => [original.id, other.id, elsewhere.id, announcement.id].includes(row.id))).toEqual([
        { ...original, description: expected }, other, elsewhere, announcement,
      ]);
    }
  } finally {
    setRemoteAnnouncements([]);
    localStorage.removeItem(key);
  }
});

it("corrects a stored collection success without changing another list or the notice identity", () => {
  const original = { id: "old", message: "Send to wallet: 9 UNIT", description: "Your coins are in your wallet.",
    category: "General", type: "Success", active: false, date: 300, href: "/wallet/activity?tab=withdrawals" };
  const other = { ...original, id: "add", href: "/wallet/activity?tab=deposits" };
  const key = notificationKey("collection-reader");
  localStorage.setItem(key, JSON.stringify([original, other]));
  try {
    const records = getNotifications("collection-reader");
    expect(records.find(row => row.id === original.id)).toEqual({ ...original, type: "Information",
      description: "A collection was seen. The wallet payment still needs a check." });
    expect(records.find(row => row.id === other.id)).toEqual(other);
  } finally { localStorage.removeItem(key); }
});

it("updates only saved transfer failures on reload and preserves their links and read state", () => {
  const account = "failed-transfer-reader";
  const key = notificationKey(account);
  const add = { id: "add", message: "Add funds: 2 VQ", description: "This did not go through.",
    category: "General", type: "Error", active: false, date: 200, href: "/wallet/activity?tab=deposits" };
  const send = { ...add, id: "send", message: "Send to wallet: 1 UNIT", active: true, href: "/wallet/activity?tab=withdrawals" };
  const announcement = { ...add, id: "notice", category: "Announcements" as const, type: "Error" as const };
  const others = [
    announcement,
    { ...add, id: "order", href: "/wallet/activity?tab=orders" },
    { ...send, id: "info", type: "Information" },
    { ...add, id: "different", description: "This did not go through. More details." },
  ];
  const original = JSON.stringify([add, send, ...others]);
  localStorage.setItem(key, original);
  setRemoteAnnouncements([announcement]);
  try {
    for (let reload = 0; reload < 2; reload++) {
      const records = getNotifications(account);
      for (const entry of [add, send]) {
        expect(records.find(row => row.id === entry.id)).toEqual({
          ...entry, description: expect.stringMatching(/did not go through.*check your balance in Funds/i),
        });
      }
      for (const entry of others) expect(records.find(row => row.id === entry.id)).toEqual(entry);
    }
    expect(localStorage.getItem(key)).toBe(original);
  } finally {
    setRemoteAnnouncements([]);
    localStorage.removeItem(key);
  }
});
