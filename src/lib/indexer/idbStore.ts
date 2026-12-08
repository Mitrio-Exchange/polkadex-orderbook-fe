// HistoryStorage over the browser's IndexedDB: one object store of lists, keyed by
// "<genesis>|<account>|<kind>" (cache.ts listKey). Opening never throws at a caller: a browser
// without IndexedDB, or one that refuses or never answers (private mode, blocked, quota), resolves to
// a reason, and cache.ts keeps the lists in memory and says so.
import { scopedKey } from "@/config/activeNetwork";
import { resilientStorage, type HistoryStorage, type ResilientStorage } from "./cache";

export const HISTORY_DB = "orderbook-history";
export const HISTORY_DB_VERSION = 1;
export const LISTS = "lists";
export const OPEN_TIMEOUT_MS = 5_000;

export type OpenedStorage = { ok: true; storage: HistoryStorage } | { ok: false; reason: "unavailable" | "failed" };

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });

export const indexedDbStorage = (db: IDBDatabase): HistoryStorage => ({
  get: async (key) => {
    const tx = db.transaction(LISTS, "readonly");
    return done(tx.objectStore(LISTS).get(key));
  },
  put: async (key, value) => {
    const tx = db.transaction(LISTS, "readwrite");
    tx.objectStore(LISTS).put(value, key);
    await finished(tx);
  },
  removePrefix: async (prefix) => {
    const tx = db.transaction(LISTS, "readwrite");
    const store = tx.objectStore(LISTS);
    // Keys are text, and "￿" sorts after every character a key holds.
    if (prefix === "") store.clear();
    else store.delete(IDBKeyRange.bound(prefix, `${prefix}￿`));
    await finished(tx);
  },
});

// The browser's IndexedDB, or null when it has none (some private modes, some embedded views).
export const browserIndexedDb = (): IDBFactory | null => {
  try {
    return typeof indexedDB === "undefined" || !indexedDB ? null : indexedDB;
  } catch {
    // Reading the global itself throws where storage is blocked.
    return null;
  }
};

export const openIndexedDbStorage = (factory: IDBFactory | null, timeoutMs = OPEN_TIMEOUT_MS): Promise<OpenedStorage> => {
  if (!factory) return Promise.resolve({ ok: false, reason: "unavailable" });
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value: OpenedStorage) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => settle({ ok: false, reason: "failed" }), timeoutMs);
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(scopedKey(HISTORY_DB), HISTORY_DB_VERSION);
    } catch {
      settle({ ok: false, reason: "failed" });
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LISTS)) db.createObjectStore(LISTS);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      // Another tab opening a newer version asks this one to let go.
      db.onversionchange = () => db.close();
      settle({ ok: true, storage: indexedDbStorage(db) });
    };
    request.onerror = () => settle({ ok: false, reason: "failed" });
    request.onblocked = () => settle({ ok: false, reason: "failed" });
  });
};

// The store History uses: IndexedDB when the browser gives it, memory otherwise, saying which.
export const openHistoryStorage = async (factory: IDBFactory | null = browserIndexedDb(), timeoutMs?: number): Promise<ResilientStorage> => {
  const opened = await openIndexedDbStorage(factory, timeoutMs);
  return opened.ok ? resilientStorage(opened.storage) : resilientStorage(null, opened.reason);
};
