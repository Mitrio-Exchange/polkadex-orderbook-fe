import { useMutation } from "@tanstack/react-query";
import { useUserAccounts } from "@aksumite/react-providers";

import { KeyWalletMismatch, KeyCheckUnavailable } from "@/lib/account/importedKey";
import { keyOpened } from "@/lib/account/lockedOut";
import { sameAddress } from "@/lib/account/sameAddress";
import { getAddressFromMnemonic } from "../helpers/getAddressFromMnemonic";
import { useProfile } from "../providers/user/profile";
import { venueService } from "../utils/orderbookService/venue/service";

import { MutateHookProps } from "./types";

export type ImportFromMnemonic = {
  main: string;
  mnemonic: string;
  name: string;
  password: string;
};

export const useImportProxyAccountMnemonic = (props: MutateHookProps) => {
  const { wallet, isReady } = useUserAccounts();
  const { onUserSelectTradingAddress } = useProfile();

  const { mutateAsync, status, error } = useMutation({
    mutationFn: async ({ main, mnemonic, name, password }: ImportFromMnemonic) => {
      if (!isReady || !main) throw new KeyCheckUnavailable();

      // Check the chosen wallet before touching a key that may already be saved.
      const address = getAddressFromMnemonic(mnemonic);
      let owner: string | null;
      try { owner = await venueService().fundingAccount(address); }
      catch { throw new KeyCheckUnavailable(); }
      if (!sameAddress(owner, main)) throw new KeyWalletMismatch();

      const { pair } = wallet.addFromMnemonic(mnemonic, name, password);
      // It may have been here with a lock that something was waiting for.
      keyOpened();
      await onUserSelectTradingAddress({
        tradeAddress: pair.address,
        isNew: true,
      });
    },
    onSuccess: () => props.onSuccess?.(),
  });

  return {
    mutateAsync,
    status,
    error,
  };
};
