import type { KeyringPair, KeyringPair$Json, KeyringPair$Meta } from "@polkadot/keyring/types";
import { accountKey } from "@polkadot/ui-keyring/defaults";
import { pairOrUndefined } from "@orderbook/core/helpers/keyringPair";
import { passkeyLockOf, type PasskeyLock } from "./passkey";

/**
 * Locking the trading key that is already in this browser (decision K1, #99; story #403).
 *
 * The stored key is one JSON record: the key, locked or not, and its details. Which passkey locks
 * it is one of those details, so the lock and the way to open it are written together or not at all.
 */
export type LockKind = "none" | "password" | "passkey";

/** What this needs of the app's wallet (providers/NetworkAccounts.tsx). */
export type LockWallet = NonNullable<Parameters<typeof pairOrUndefined>[0]> & {
  _keyring: {
    keyring: { createFromJson(json: KeyringPair$Json, ignoreChecksum?: boolean): KeyringPair; addPair(pair: KeyringPair): unknown };
    encryptAccount(pair: KeyringPair, password: string): void;
  };
};

/* ui-keyring keeps the store it was given and does not say so in its types. */
type Stored = { _store: { get(key: string, take: (json: unknown) => void): void } };

export class KeyLockError extends Error {}

/**
 * The lock on the key as this browser has stored it, which is what a reload will meet. The key
 * store's own list is not asked: it takes a new record before it knows the browser kept it.
 */
export const lockKind = (wallet: LockWallet, address: string): LockKind => {
  let json: Partial<KeyringPair$Json> | undefined;
  (wallet._keyring as unknown as Stored)._store.get(accountKey(address), (kept) => { json = kept as typeof json; });
  if (passkeyLockOf(json?.meta)) return "passkey";
  const type = json?.encoding?.type;
  return !type || [type].flat().includes("none") ? "none" : "password";
};

/**
 * Lock, change the lock, or remove it (an empty password). The key must be open.
 *
 * The new record is opened once, apart from the stored one, before it replaces it: a key that its
 * own lock cannot open would be lost to this browser.
 */
export const setKeyLock = (wallet: LockWallet, address: string, password: string, passkey?: PasskeyLock): void => {
  const pair = pairOrUndefined(wallet, address);
  if (!pair || pair.isLocked) throw new KeyLockError("The key must be open to change its lock");
  if (passkey && !password) throw new KeyLockError("A passkey lock needs its password");
  const meta: KeyringPair$Meta = { ...pair.meta, keyLock: passkey };
  const copy = pair.derive("", meta);
  const trial = wallet._keyring.keyring.createFromJson(copy.toJson(password || undefined), true);
  trial.unlock(password);
  const same = trial.address === pair.address && !trial.isLocked;
  trial.lock();
  copy.lock();
  if (!same) throw new KeyLockError("The new lock did not open the key");

  const before = pair.meta.keyLock;
  try {
    pair.setMeta({ keyLock: passkey });
    wallet._keyring.encryptAccount(pair, password);
  } catch (error) {
    // The browser would not store it. The page's own copy goes back to what is stored.
    pair.setMeta({ keyLock: before });
    wallet._keyring.keyring.addPair(pair);
    throw error;
  }
  // Storing puts a closed key in the pair's place. Open it, so work on this page goes on.
  pairOrUndefined(wallet, address)?.unlock(password);
};

/** A copy of a key's details for a file that has a password of its own. */
export const withoutKeyLock = <T extends object>(meta: T): Omit<T, "keyLock"> => {
  const { keyLock: _lock, ...rest } = meta as T & { keyLock?: unknown };
  return rest;
};
