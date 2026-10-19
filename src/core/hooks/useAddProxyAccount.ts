import { UseQueryResult, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ExtensionAccount,
  useTransactionManager,
  useUserAccounts,
} from "@aksumite/react-providers";
import {
  enabledFeatures,
  getAddressFromMnemonic,
} from "@orderbook/core/helpers";
import { MutateHookProps } from "@orderbook/core/hooks/types";
import { KeyringPair$Json } from "@polkadot/keyring/types";

import { NOTIFICATIONS } from "../constants";
import { useSettingsProvider } from "../providers/public/settings";
import { useProfile } from "../providers/user/profile";
import { venueService } from "../utils/orderbookService/venue/service";
import type { Extrinsic } from "../utils/orderbookService/venue/chain";

import { handleTransaction } from "./../helpers/signAndSendExtrinsic";
import { refreshAccounts } from "./venueQueries";
const { googleDriveStore } = enabledFeatures;

export type KeyringTypeProxy = {
  mnemonic: string;
  name: string;
  password?: string;
  importType?: "Local" | "GDrive";
};

export type AddProxyAccountArgs = {
  tokenFeeId?: string;
  selectedWallet?: ExtensionAccount;
} & KeyringTypeProxy;

interface UseAddProxyAccount extends MutateHookProps {
  onSetTempMnemonic: (value: string) => void;
  onRefetchGoogleDriveAccounts: UseQueryResult["refetch"];
  onAddAccountFromJson: (json: KeyringPair$Json) => void;
}

// A new trading key, made in this browser and added on chain by the funding wallet: the settlement
// pallet's `register` the first time, then `add_proxy` (pallet README), in one signature where the
// runtime has utility.batchAll and in two where it does not. The key is kept only once the chain
// has it.
export function useAddProxyAccount({
  onSetTempMnemonic,
  onSuccess,
  onError,
  onRefetchGoogleDriveAccounts,
  onAddAccountFromJson,
}: UseAddProxyAccount) {
  const queryClient = useQueryClient();
  const { wallet } = useUserAccounts();
  const { onPushNotification } = useSettingsProvider();
  const { onUserSelectTradingAddress } = useProfile();
  const { addToTxQueue } = useTransactionManager();

  const { mutateAsync, status, error } = useMutation({
    mutationFn: async (addProxyArgs: AddProxyAccountArgs) => {
      if (!wallet) throw new Error("This browser's key store is not ready yet");

      const { selectedWallet, mnemonic, name, password, importType } = addProxyArgs;
      if (!selectedWallet) throw new Error("Funding account not selected");

      const venue = venueService();
      const send = async (call: Extrinsic) => {
        const signed = await call.signAsync(selectedWallet.address, {
          signer: selectedWallet.signer,
        });
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        addToTxQueue(signed);
        await handleTransaction(signed);
      };

      const proxy = getAddressFromMnemonic(mnemonic);
      const add = await venue.calls.addProxy(proxy);
      if (await venue.registered(selectedWallet.address)) await send(add);
      else {
        const register = await venue.calls.register();
        const both = await venue.calls.batch([register, add]);
        for (const call of both ? [both] : [register, add]) await send(call);
      }

      const { pair } = wallet.addFromMnemonic(mnemonic, name, password);
      if (importType === "GDrive" && googleDriveStore) {
        const jsonAccount = pair.toJson(password);
        await onAddAccountFromJson(jsonAccount);
        await onRefetchGoogleDriveAccounts();
      }

      onSetTempMnemonic(mnemonic);
      // The new key trades for the account that added it.
      await onUserSelectTradingAddress({ tradeAddress: pair.address, isNew: true });
    },
    onSettled: () => refreshAccounts(queryClient),
    onError: (error: Error) => {
      onError?.(error);
      console.log(error);
    },
    onSuccess: () => {
      onSuccess?.("Trading account created");
      onPushNotification(NOTIFICATIONS.newTradingAccount());
    },
  });

  return {
    mutateAsync,
    status,
    error,
  };
}
