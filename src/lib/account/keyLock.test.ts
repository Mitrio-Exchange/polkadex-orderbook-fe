import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Keyring } from "@polkadot/ui-keyring";
import { BrowserStore } from "@polkadot/ui-keyring/stores/Browser";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { u8aToHex } from "@polkadot/util";
import { attemptUnlock } from "./lockState";
import { KeyLockError, lockKind, setKeyLock, withoutKeyLock, type LockWallet } from "./keyLock";
import { passkeyLockOf } from "./passkey";

/* The app's own key store, on the browser's storage. `reload` is a new page over the same storage. */
const LOCK = { version: 1 as const, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };
const reload = () => {
  const keyring = new Keyring();
  // The library allows one set of menu options for each page load. They play no part here.
  keyring.keyringOption.init = () => undefined;
  keyring.loadAll({ type: "sr25519", ss58Format: 88, isDevelopment: false, store: new BrowserStore() });
  return { keyring, wallet: { getPair: (a: string) => keyring.getPair(a), _keyring: keyring } as unknown as LockWallet };
};
const setUp = () => {
  const page = reload();
  const { pair } = page.keyring.addUri("//Device", "", { name: "This device" });
  page.wallet.getPair(pair.address)!.unlock("");
  return { ...page, address: pair.address, publicKey: u8aToHex(pair.publicKey) };
};
const opens = (wallet: LockWallet, address: string, password: string) => {
  const pair = wallet.getPair(address)!;
  return pair.isLocked && attemptUnlock(pair, password).ok && !pair.isLocked;
};
beforeAll(async () => { await cryptoWaitReady(); });
beforeEach(() => localStorage.clear());

describe("locking this device's key", () => {
  it("starts with no lock, as setup leaves it", () => {
    const { wallet, address } = setUp();
    expect(lockKind(wallet, address)).toBe("none");
    expect(opens(reload().wallet, address, "")).toBe(true);
  });

  it("opens after a reload with the password, and with nothing else", () => {
    const { wallet, address, publicKey } = setUp();
    setKeyLock(wallet, address, "correct horse battery");
    expect(lockKind(wallet, address)).toBe("password");
    const next = reload().wallet;
    expect(lockKind(next, address)).toBe("password");
    for (const wrong of ["", "correct horse", "Correct horse battery"]) expect(opens(next, address, wrong)).toBe(false);
    expect(opens(next, address, "correct horse battery")).toBe(true);
    expect(u8aToHex(next.getPair(address)!.publicKey)).toBe(publicKey);
    expect(next.getPair(address)!.meta.name).toBe("This device");
    expect(next.getPair(address)!.sign("trade")).toHaveLength(64);
  });

  it("leaves the key open for the page that locked it", () => {
    const { wallet, address } = setUp();
    setKeyLock(wallet, address, "correct horse battery");
    expect(wallet.getPair(address)!.isLocked).toBe(false);
  });

  it("stores the passkey to ask for with the key, and never the password", () => {
    const { wallet, address } = setUp();
    setKeyLock(wallet, address, "worked-out-by-the-passkey", LOCK);
    const next = reload().wallet;
    expect(lockKind(next, address)).toBe("passkey");
    expect(passkeyLockOf(next.getPair(address)!.meta)).toEqual(LOCK);
    expect(opens(next, address, "worked-out-by-the-passkey")).toBe(true);
    expect(JSON.stringify({ ...localStorage })).not.toContain("worked-out-by-the-passkey");
  });

  it("changes a passkey lock into a password lock and forgets the passkey", () => {
    const { wallet, address } = setUp();
    setKeyLock(wallet, address, "worked-out-by-the-passkey", LOCK);
    setKeyLock(wallet, address, "correct horse battery");
    const next = reload().wallet;
    expect(lockKind(next, address)).toBe("password");
    expect(passkeyLockOf(next.getPair(address)!.meta)).toBeNull();
    expect(opens(next, address, "worked-out-by-the-passkey")).toBe(false);
    expect(opens(next, address, "correct horse battery")).toBe(true);
  });

  it("removes a lock", () => {
    const { wallet, address } = setUp();
    setKeyLock(wallet, address, "worked-out-by-the-passkey", LOCK);
    setKeyLock(wallet, address, "");
    const next = reload().wallet;
    expect(lockKind(next, address)).toBe("none");
    expect(opens(next, address, "")).toBe(true);
  });

  it("finds the lock when the address is written with another prefix", () => {
    const { wallet, keyring, address } = setUp();
    setKeyLock(wallet, address, "correct horse battery");
    expect(lockKind(wallet, keyring.encodeAddress(address, 42))).toBe("password");
  });
});

describe("what stops a change before the stored key is touched", () => {
  const stored = () => JSON.stringify({ ...localStorage });

  it("needs the key open", () => {
    const { address } = setUp();
    const { wallet } = reload();
    const before = stored();
    expect(() => setKeyLock(wallet, address, "correct horse battery")).toThrow(KeyLockError);
    expect(stored()).toBe(before);
  });

  it("refuses a passkey lock with an empty password, which would be no lock", () => {
    const { wallet, address } = setUp();
    const before = stored();
    expect(() => setKeyLock(wallet, address, "", LOCK)).toThrow(KeyLockError);
    expect(stored()).toBe(before);
  });

  it("keeps the old record when the new one does not open", () => {
    const { wallet, keyring, address } = setUp();
    const before = stored();
    vi.spyOn(keyring.keyring, "createFromJson").mockReturnValue({ address, isLocked: true, unlock() { throw new Error("bad"); }, lock() {} } as never);
    expect(() => setKeyLock(wallet, address, "correct horse battery")).toThrow();
    expect(stored()).toBe(before);
    expect(lockKind(wallet, address)).toBe("none");
    expect(wallet.getPair(address)!.meta.keyLock).toBeUndefined();
  });

  it("keeps the old record when the new one opens another key", () => {
    const { wallet, keyring, address } = setUp();
    const before = stored();
    vi.spyOn(keyring.keyring, "createFromJson").mockReturnValue({ address: "other", isLocked: false, unlock() {}, lock() {} } as never);
    expect(() => setKeyLock(wallet, address, "correct horse battery")).toThrow(KeyLockError);
    expect(stored()).toBe(before);
  });
});

it("goes back to the stored key when the browser refuses to store the new one", () => {
  const { wallet, address } = setUp();
  const before = JSON.stringify({ ...localStorage });
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  expect(() => setKeyLock(wallet, address, "worked-out-by-the-passkey", LOCK)).toThrow("quota");
  full.mockRestore();
  expect(JSON.stringify({ ...localStorage })).toBe(before);
  const pair = wallet.getPair(address)!;
  expect(pair.isLocked).toBe(false);
  expect(passkeyLockOf(pair.meta)).toBeNull();
  setKeyLock(wallet, address, "correct horse battery");
  expect(opens(reload().wallet, address, "correct horse battery")).toBe(true);
});

it("drops only the lock from a key's details", () => {
  expect(withoutKeyLock({ name: "This device", keyLock: LOCK })).toEqual({ name: "This device" });
});

it("says what the browser stored, not what the page tried to store", () => {
  const { wallet, keyring, address } = setUp();
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  expect(() => setKeyLock(wallet, address, "correct horse battery")).toThrow("quota");
  full.mockRestore();
  // Another key is added, which draws the key store's own list again, with the record it never kept.
  keyring.addUri("//Another", "", { name: "Another" });
  expect(lockKind(wallet, address)).toBe("none");
  expect(opens(reload().wallet, address, "")).toBe(true);
});

it("has no lock to report for a key this browser does not hold", () => {
  const { wallet, keyring } = setUp();
  expect(lockKind(wallet, keyring.createFromUri("//Elsewhere").address)).toBe("none");
});
