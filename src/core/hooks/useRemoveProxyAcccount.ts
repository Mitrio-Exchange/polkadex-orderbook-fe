import { MutateHookProps } from "@orderbook/core/hooks/types";
import {
  ExtensionAccount,
  useTransactionManager,
  useUserAccounts,
} from "@aksumite/react-providers";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { handleTransaction, removeFromStorage } from "@orderbook/core/helpers";
import { ACTIVE_ACCOUNT_KEY } from "@orderbook/core/providers/user/profile/constants";
import { KeyringPair } from "@polkadot/keyring/types";

import { NOTIFICATIONS } from "../constants";
import { useSettingsProvider } from "../providers/public/settings";
import { venueService } from "../utils/orderbookService/venue/service";

import { refreshAccounts } from "./venueQueries";

export type RemoveProxyAccountArgs = {
  proxy: string;
  tokenFeeId?: string;
  selectedWallet?: ExtensionAccount;
};

interface RemoveProxyAccount extends MutateHookProps {
  onRemoveGoogleDrive: (value: string) => Promise<void>;
  googleDriveAccounts: KeyringPair[];
}

// The settlement pallet's `remove_proxy`, signed by the funding wallet; once finalised the key signs
// nothing more, its session is forgotten, and the deposit held for it is released (pallet README).
export function useRemoveProxyAccount({
  onRemoveGoogleDrive,
  googleDriveAccounts,
  onError,
  onSuccess,
}: RemoveProxyAccount) {
  const queryClient = useQueryClient();
  const { wallet, localAddresses } = useUserAccounts();
  const { selectedAddresses, onUserLogout } = useProfile();
  const { onPushNotification } = useSettingsProvider();
  const { addToTxQueue } = useTransactionManager();

  const { mutateAsync, status, error } = useMutation({
    mutationFn: async ({ proxy, selectedWallet }: RemoveProxyAccountArgs) => {
      if (!wallet) throw new Error("This browser's key store is not ready yet");

      if (!selectedWallet) throw new Error("seletedWallet is not defined");

      const venue = venueService();
      const call = await venue.calls.removeProxy(proxy);
      const signed = await call.signAsync(selectedWallet.address, {
        signer: selectedWallet.signer,
      });
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      addToTxQueue(signed);
      await handleTransaction(signed);
      venue.forget(proxy);

      if (proxy === selectedAddresses.tradeAddress) {
        onUserLogout();
        removeFromStorage(ACTIVE_ACCOUNT_KEY);
      }
      const isGDriveStored = googleDriveAccounts?.some((e) =>
        e.address.includes(proxy)
      );
      const isLocalStored = localAddresses.includes(proxy);
      if (isGDriveStored) await onRemoveGoogleDrive(proxy);
      if (isLocalStored) wallet.remove(proxy);
    },
    onSettled: () => refreshAccounts(queryClient),
    onError: (error) => onError?.(error as Error),
    onSuccess: () => {
      onSuccess?.("Trading account removed from blockchain");
      onPushNotification(NOTIFICATIONS.removeTradingAccount());
    },
  });

  return {
    mutateAsync,
    status,
    error,
  };
}
