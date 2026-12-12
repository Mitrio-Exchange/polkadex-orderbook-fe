import { useMutation } from "@tanstack/react-query";
import { useUserAccounts } from "@aksumite/react-providers";

import { KeyWalletMismatch } from "@/lib/account/importedKey";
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
      if (!isReady) throw new Error("Can't import before initialization.");

      // Check the chosen wallet before touching a key that may already be saved.
      const address = getAddressFromMnemonic(mnemonic);
      const owner = await venueService().fundingAccount(address);
      if (!sameAddress(owner, main)) throw new KeyWalletMismatch();

      const { pair } = wallet.addFromMnemonic(mnemonic, name, password);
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
