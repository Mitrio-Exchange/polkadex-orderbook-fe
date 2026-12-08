// The IndexedDB adapter, thinly: fake-indexeddb is not installed (not available offline), so this is
// a small hand fake of the few calls idbStore.ts makes. The cache's logic is tested through the
// memory store in cache.test.ts; this proves the adapter opens, upgrades, reads, writes, clears by
// prefix and falls back when the browser refuses.
import { scopedKey } from "@/config/activeNetwork";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HISTORY_DB, LISTS, browserIndexedDb, openHistoryStorage, openIndexedDbStorage } from "./idbStore";

type Handler = (() => void) | null;

class FakeRequest<T = unknown> {
  result!: T;
  error: Error | null = null;
  onsuccess: Handler = null;
  onerror: Handler = null;
  onupgradeneeded: Handler = null;
  onblocked: Handler = null;
}

class FakeRange {
  constructor(readonly lower: string, readonly upper: string) {}
  includes(key: string) {
    return key >= this.lower && key <= this.upper;
  }
}

const later = (fn: () => void) => setTimeout(fn, 0);

class FakeDb {
  stores = new Map<string, Map<string, unknown>>();
  closed = false;
  onversionchange: Handler = null;
  objectStoreNames = { contains: (name: string) => this.stores.has(name) };
  createObjectStore(name: string) {
    this.stores.set(name, new Map());
  }
  close() {
    this.closed = true;
  }
  transaction(name: string) {
    if (this.closed) throw new Error("InvalidStateError: the database connection is closing");
    const map = this.stores.get(name);
    if (!map) throw new Error("NotFoundError");
    const tx = { oncomplete: null as Handler, onerror: null as Handler, onabort: null as Handler, error: null, objectStore: () => store };
    const ask = <T>(fn: () => T) => {
      const r = new FakeRequest<T>();
      later(() => {
        r.result = fn();
        r.onsuccess?.();
      });
      return r;
    };
    const store = {
      get: (key: string) => ask(() => (map.has(key) ? JSON.parse(JSON.stringify(map.get(key))) : undefined)),
      put: (value: unknown, key: string) => ask(() => map.set(key, JSON.parse(JSON.stringify(value)))),
      delete: (range: FakeRange) => ask(() => [...map.keys()].filter((k) => range.includes(k)).forEach((k) => map.delete(k))),
      clear: () => ask(() => map.clear()),
    };
    later(() => later(() => tx.oncomplete?.()));
    return tx;
  }
}

const fakeFactory = (behaviour: "ok" | "throws" | "error" | "blocked" | "silent" = "ok") => {
  const dbs = new Map<string, { db: FakeDb; version: number }>();
  const factory = {
    dbs,
    open: (name: string, version: number) => {
      if (behaviour === "throws") throw new Error("SecurityError");
      const request = new FakeRequest<FakeDb>();
      later(() => {
        if (behaviour === "silent") return;
        if (behaviour === "error") {
          request.error = new Error("UnknownError");
          request.onerror?.();
          return;
        }
        if (behaviour === "blocked") {
          request.onblocked?.();
          return;
        }
        let entry = dbs.get(name);
        if (!entry) dbs.set(name, (entry = { db: new FakeDb(), version: 0 }));
        request.result = entry.db;
        if (entry.version < version) {
          entry.version = version;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });
      return request;
    },
  };
  return factory;
};

const asFactory = (f: ReturnType<typeof fakeFactory>) => f as unknown as IDBFactory;

beforeEach(() => {
  vi.stubGlobal("IDBKeyRange", { bound: (lower: string, upper: string) => new FakeRange(lower, upper) });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the IndexedDB adapter", () => {
  it("opens, creates its store once, and round-trips a list", async () => {
    const factory = fakeFactory();
    const opened = await openIndexedDbStorage(asFactory(factory));
    expect(opened.ok).toBe(true);
    expect(factory.dbs.get(scopedKey(HISTORY_DB))?.db.objectStoreNames.contains(LISTS)).toBe(true);
    if (!opened.ok) return;
    await opened.storage.put("g|a|trades", { rows: [1, 2] });
    expect(await opened.storage.get("g|a|trades")).toEqual({ rows: [1, 2] });
    expect(await opened.storage.get("g|a|orders")).toBeUndefined();
    // A second open reuses the store rather than recreating it.
    const again = await openIndexedDbStorage(asFactory(factory));
    expect(again.ok && (await again.storage.get("g|a|trades"))).toEqual({ rows: [1, 2] });
  });

  it("removes by prefix, and everything with an empty prefix", async () => {
    const opened = await openIndexedDbStorage(asFactory(fakeFactory()));
    if (!opened.ok) throw new Error("the fake did not open");
    for (const key of ["g1|a|trades", "g1|a|orders", "g1|b|trades", "g2|a|trades"]) await opened.storage.put(key, 1);
    await opened.storage.removePrefix("g1|a|");
    expect(await Promise.all(["g1|a|trades", "g1|a|orders", "g1|b|trades", "g2|a|trades"].map((k) => opened.storage.get(k)))).toEqual([undefined, undefined, 1, 1]);
    await opened.storage.removePrefix("");
    expect(await opened.storage.get("g2|a|trades")).toBeUndefined();
  });

  it.each([
    ["no IndexedDB", null, "unavailable"],
    ["open throws (private mode)", "throws", "failed"],
    ["open errors", "error", "failed"],
    ["open is blocked", "blocked", "failed"],
  ] as const)("%s resolves to a reason, never a throw", async (_, behaviour, reason) => {
    const factory = behaviour === null ? null : asFactory(fakeFactory(behaviour));
    expect(await openIndexedDbStorage(factory)).toEqual({ ok: false, reason });
  });

  it("an open that never answers times out", async () => {
    vi.useFakeTimers();
    try {
      const pending = openIndexedDbStorage(asFactory(fakeFactory("silent")), 100);
      await vi.advanceTimersByTimeAsync(100);
      expect(await pending).toEqual({ ok: false, reason: "failed" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("History's store says which it uses, and falls back when the connection closes", async () => {
    const factory = fakeFactory();
    const storage = await openHistoryStorage(asFactory(factory));
    expect(storage.mode()).toEqual({ kind: "indexeddb" });
    await storage.put("k", 1);
    factory.dbs.get(scopedKey(HISTORY_DB))!.db.close();
    await storage.put("k", 2);
    expect(storage.mode()).toEqual({ kind: "memory", reason: "failed" });
    expect(await storage.get("k")).toBe(2);
    expect((await openHistoryStorage(null)).mode()).toEqual({ kind: "memory", reason: "unavailable" });
    expect((await openHistoryStorage(asFactory(fakeFactory("throws")))).mode()).toEqual({ kind: "memory", reason: "failed" });
  });

  it("finds no IndexedDB in this test browser, and says so rather than throwing", () => {
    // jsdom has none; the app then keeps History in memory.
    expect(browserIndexedDb()).toBeNull();
  });
});
