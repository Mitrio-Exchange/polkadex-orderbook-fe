import { useEffect, useState, type PropsWithChildren } from "react";
import { LocalAccountsContext } from "@aksumite/react-providers";
import { BrowserWallet } from "@aksumite/local-wallets";
import { BrowserStore } from "@polkadot/ui-keyring/stores/Browser";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { activeNetwork } from "@/config/activeNetwork";
import { followStoredKeys } from "@/lib/account/followStoredKeys";
import { networkKeyringStore, type WalletScope } from "@/config/keyringScope";

export class NetworkWallet extends BrowserWallet {
  private ready = false;
  private initializing?: Promise<void>;

  constructor(private scope: WalletScope & {ss58: number; network: string}) { super(); }
  isReady() { return this.ready; }
  init() {
    this.initializing ??= cryptoWaitReady().then(() => {
      if (!/^0x[\da-f]{64}$/.test(this.scope.genesisHash) || !/^\d+$/.test(this.scope.venueId)) {
        throw new Error("The wallet needs a configured settlement chain and venue");
      }
      const store = networkKeyringStore(new BrowserStore(), this.scope);
      this._keyring.loadAll({
        type: "sr25519", ss58Format: this.scope.ss58, genesisHash: this.scope.genesisHash as `0x${string}`,
        isDevelopment: false, store,
      });
      // ui-keyring hides its development pairs in the accounts list but still
      // returns their unlocked signers by address. Remove them in memory.
      if (this.scope.network === "mainnet") {
        const ring = this._keyring.keyring;
        for (const pair of ring.getPairs()) {
          if (pair.meta.isTesting) ring.removePair(pair.address);
        }
      }
      followStoredKeys(this._keyring, store);
      this.ready = true;
    }).catch(error => { this.initializing = undefined; throw error; });
    return this.initializing;
  }
}

const wallet = new NetworkWallet(activeNetwork);
export function NetworkAccounts({ children }: PropsWithChildren) {
  const [addresses, setAddresses] = useState<string[]>([]);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;
    wallet.init().then(() => {
      if (!mounted) return;
      const subscription = wallet._keyring.accounts.subject.subscribe(accounts => setAddresses(Object.keys(accounts)));
      unsubscribe = () => subscription.unsubscribe();
    }).catch(reason => { if (mounted) setError(reason); });
    return () => { mounted = false; unsubscribe?.(); };
  }, []);
  if (error) throw error;
  return <LocalAccountsContext.Provider value={{wallet, isReady: wallet.isReady(), localAddresses: addresses}}>
    {children}
  </LocalAccountsContext.Provider>;
}
