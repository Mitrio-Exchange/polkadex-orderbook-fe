import type { KeyringPair$Json } from "@polkadot/keyring/types";
import type { KeyringStore } from "@polkadot/ui-keyring/types";
import type { Keyring } from "@polkadot/ui-keyring";
import { keyOpened } from "./lockedOut";
import { accountKey } from "@polkadot/ui-keyring/defaults";

/**
 * Keep this page's keys in step with a lock changed in another tab (story #403).
 *
 * The key store reads the browser's storage once. A page that was open when another tab changed the
 * lock would go on asking for the old passkey, which may be deleted by now. A closed key is read
 * again. An open one stays open, for the work it may be in the middle of, and learns only which
 * lock is stored. Nothing is written, so two tabs cannot answer each other.
 */
export function followStoredKeys(keyring: Keyring, store: KeyringStore): () => void {
  const follow = (event: StorageEvent) => {
    if (!event.key || !event.newValue) return;
    for (const pair of keyring.keyring.getPairs()) {
      const key = accountKey(pair.address);
      if (!event.key.endsWith(key)) continue;
      store.get(key, (kept) => {
        const json = kept as KeyringPair$Json | undefined;
        if (!json?.encoded) return;
        if (pair.isLocked) {
          keyring.keyring.addPair(keyring.keyring.createFromJson(json, true));
          // Its lock was removed. What waits here for the key can start.
          if ([json.encoding?.type].flat().includes("none")) keyOpened();
        }
        else pair.setMeta({ keyLock: json.meta?.keyLock });
        // The pages read keys through this list, so they draw again.
        keyring.accounts.subject.next(keyring.accounts.subject.getValue());
      });
    }
  };
  window.addEventListener("storage", follow);
  return () => window.removeEventListener("storage", follow);
}
