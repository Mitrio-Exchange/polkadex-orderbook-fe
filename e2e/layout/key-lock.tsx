import { useState } from "react";
import { useUserAccounts } from "@aksumite/react-providers";
import { NetworkAccounts } from "../../src/providers/NetworkAccounts";
import { KeyLock } from "../../src/components/account/KeyLock";
import { UnlockModal } from "../../src/components/account/UnlockModal";

/* The app's own key store, lock panel and unlock prompt, with one key made for this page only. */
function Key() {
  const { wallet, localAddresses, isReady } = useUserAccounts();
  const [asking, setAsking] = useState(false);
  const [used, setUsed] = useState(0);
  const address = localAddresses?.[0];
  if (!isReady) return <p>Starting</p>;
  if (!address) return <button onClick={() => wallet.addFromMnemonic("//LayoutFixture", "This device", "")}>Make a key</button>;
  const pair = wallet.getPair(address)!;
  const use = () => { pair.sign("a trade"); setUsed((n) => n + 1); };
  return <div style={{ maxWidth: 360 }}>
    <KeyLock address={address} />
    <button onClick={() => (pair.isLocked ? setAsking(true) : use())}>Use the key</button>
    <output>Used {used}</output>
    <UnlockModal open={asking} account={pair} purpose="use this key" onClose={() => setAsking(false)} onUnlocked={use} />
  </div>;
}
export const KeyLockFixture = () => <NetworkAccounts><Key /></NetworkAccounts>;
