import { Keyring } from "@polkadot/api";

import { activeNetwork } from "@/config/activeNetwork";

export const getAddressFromMnemonic = (mnemonic: string) => {
  const keyring = new Keyring({ type: "sr25519", ss58Format: activeNetwork.ss58 });
  const pair = keyring.createFromUri(mnemonic);
  return pair.address;
};
