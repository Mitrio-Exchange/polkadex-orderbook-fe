import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Keyring } from "@polkadot/ui-keyring";
import { BrowserStore } from "@polkadot/ui-keyring/stores/Browser";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { networkKeyringStore } from "@/config/keyringScope";
import { attemptUnlock } from "./lockState";
import { followStoredKeys } from "./followStoredKeys";
import { setKeyLock, type LockWallet } from "./keyLock";
import { isLockedOut, setLockedOut } from "./lockedOut";
import { passkeyLockOf } from "./passkey";

/* Two tabs are two key stores over one browser storage. A tab hears only of the other's changes. */
const LOCK = { version: 1 as const, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };
const OTHER = { ...LOCK, id: "CAgICAgICAgICAgICAgICA" };
const SCOPE = { genesisHash: `0x${"ab".repeat(32)}`, venueId: "3" };
let stop: (() => void)[] = [];
const tab = () => {
  const store = networkKeyringStore(new BrowserStore(), SCOPE);
  const keyring = new Keyring();
  keyring.keyringOption.init = () => undefined;
  keyring.loadAll({ type: "sr25519", ss58Format: 88, isDevelopment: false, store });
  return { keyring, store, wallet: { getPair: (a: string) => keyring.getPair(a), _keyring: keyring } as unknown as LockWallet };
};
const follow = (page: ReturnType<typeof tab>) => { stop.push(followStoredKeys(page.keyring, page.store)); };
const told = (change: () => void) => {
  const before = { ...localStorage };
  change();
  for (const key of Object.keys(localStorage)) if (before[key] !== localStorage[key])
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue: before[key] ?? null, newValue: localStorage[key] }));
};
let address = "";
beforeAll(async () => { await cryptoWaitReady(); });
beforeEach(() => {
  localStorage.clear();
  const first = tab();
  address = first.keyring.addUri("//Device", "", { name: "This device" }).pair.address;
  first.wallet.getPair(address)!.unlock("");
  setKeyLock(first.wallet, address, "old-secret", OTHER);
});
afterEach(() => { stop.forEach((end) => end()); stop = []; });

describe("a lock changed in another tab", () => {
  it("asks for the new passkey here, and the new secret opens the key", () => {
    const here = tab(), there = tab();
    follow(here);
    const drawn = vi.fn();
    here.keyring.accounts.subject.subscribe(drawn);
    there.wallet.getPair(address)!.unlock("old-secret");
    // The library shares this list between key stores, so only what follows the change counts.
    told(() => { setKeyLock(there.wallet, address, "new-secret", LOCK); drawn.mockClear(); });
    const pair = here.wallet.getPair(address)!;
    expect(passkeyLockOf(pair.meta)).toEqual(LOCK);
    expect(attemptUnlock(pair, "old-secret").ok).toBe(false);
    expect(attemptUnlock(pair, "new-secret").ok).toBe(true);
    expect(drawn).toHaveBeenCalled();
  });

  it("keeps an open key open here, and learns which lock is stored", () => {
    const here = tab(), there = tab();
    follow(here);
    const pair = here.wallet.getPair(address)!;
    pair.unlock("old-secret");
    there.wallet.getPair(address)!.unlock("old-secret");
    told(() => setKeyLock(there.wallet, address, "new-secret", LOCK));
    expect(here.wallet.getPair(address)).toBe(pair);
    expect(pair.isLocked).toBe(false);
    expect(passkeyLockOf(pair.meta)).toEqual(LOCK);
  });

  it("stops asking for the key when its lock was removed, and not when it was only changed", () => {
    const here = tab(), there = tab();
    follow(here);
    setLockedOut(true);
    there.wallet.getPair(address)!.unlock("old-secret");
    told(() => setKeyLock(there.wallet, address, "new-secret", LOCK));
    expect(isLockedOut()).toBe(true);
    told(() => setKeyLock(there.wallet, address, ""));
    expect(isLockedOut()).toBe(false);
    expect(attemptUnlock(here.wallet.getPair(address)!, "").ok).toBe(true);
  });

  it("writes nothing, so two tabs do not answer each other", () => {
    const here = tab(), there = tab();
    follow(here);
    there.wallet.getPair(address)!.unlock("old-secret");
    let written: unknown;
    told(() => { setKeyLock(there.wallet, address, "new-secret", LOCK); written = vi.spyOn(Storage.prototype, "setItem"); });
    expect(written).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("leaves the key alone for other storage, a removal, and after the page stops listening", () => {
    const here = tab();
    follow(here);
    const pair = here.wallet.getPair(address)!;
    const key = Object.keys(localStorage)[0];
    for (const event of [{ key: "theme", newValue: "dark" }, { key, newValue: null }, { key: null, newValue: null }])
      window.dispatchEvent(new StorageEvent("storage", event));
    expect(here.wallet.getPair(address)).toBe(pair);
    stop.forEach((end) => end());
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: "{}" }));
    expect(here.wallet.getPair(address)).toBe(pair);
  });
});
