import { useMutation } from "@tanstack/react-query";
import { useUserAccounts } from "@aksumite/react-providers";
import {
  EncryptedJsonEncoding,
  EncryptedJsonVersion,
} from "@polkadot/util-crypto/types";

import { sameAddress } from "@/lib/account/sameAddress";
import { useProfile } from "../providers/user/profile";

import { MutateHookProps } from "./types";

export interface DecodedFile {
  encoded: string;
  encoding: {
    content: string[];
    type: EncryptedJsonEncoding | EncryptedJsonEncoding[];
    version: EncryptedJsonVersion;
  };
  address: string;
  meta: {
    name: string;
    whenCreated: number;
  };
}

export type ImportFromFile = {
  file: DecodedFile;
  password: string;
};
export const useImportProxyAccount = ({ linkedAddresses, onSuccess }: MutateHookProps & { linkedAddresses: string[] }) => {
  const { wallet } = useUserAccounts();
  const { onUserSelectTradingAddress } = useProfile();

  const { mutateAsync, status, error } = useMutation({
    mutationFn: async ({ file, password }: ImportFromFile) => {
      const pair = wallet.import(file, password);
      // Import is local. Start the existing selection flow only for a key the
      // chain has already listed for the current funding wallet.
      if (linkedAddresses.some(address => sameAddress(address, pair.address))) {
        await onUserSelectTradingAddress({ tradeAddress: pair.address, isNew: true });
      }
      onSuccess?.();
    },
  });

  return {
    mutateAsync,
    status,
    error,
  };
};
