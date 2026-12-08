import type { KeyringStore } from "@polkadot/ui-keyring/types";

// Only this original deployment used the unprefixed store before network profiles.
const ORIGINAL_GENESIS = "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7";
export type WalletScope = {genesisHash: string; venueId: string};

export function networkKeyringStore(base: KeyringStore, scope: WalletScope): KeyringStore {
  const genesis = scope.genesisHash.toLowerCase();
  const legacy = genesis === ORIGINAL_GENESIS && scope.venueId === "0";
  const namespace = "orderbook-wallet:";
  const prefix = legacy ? "" : `${namespace}${genesis}:${scope.venueId}:`;
  return {
    all: callback => base.all((key, value) => {
      if (legacy ? !key.startsWith(namespace) : key.startsWith(prefix)) callback(key.slice(prefix.length), value);
    }),
    get: (key, callback) => base.get(prefix + key, callback),
    set: (key, value, callback) => base.set(prefix + key, value, callback),
    remove: (key, callback) => base.remove(prefix + key, callback),
  };
}
