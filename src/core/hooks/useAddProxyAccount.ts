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
import type { DeviceApproval } from "../utils/orderbookService/venue/deviceRegistration";
import { walletKey } from "@/venue/signer";
import { VenueError } from "@/venue/errors";
import { pairOrUndefined } from "../helpers/keyringPair";
import { deviceSetupStore } from "./useDeviceSetup";
import { sendSetupTransaction } from "../utils/orderbookService/venue/setupReceipt";
import { SetupRetry } from "@/lib/account/setupOutcome";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { venueConfig } from "@/config/venue";
import { sameAccount } from "@/venue/codec";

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
  deviceApproval?: DeviceApproval;
  resumeProxy?: string;
} & KeyringTypeProxy;

interface UseAddProxyAccount extends MutateHookProps {
  onSetTempMnemonic: (value: string) => void;
  onRefetchGoogleDriveAccounts: UseQueryResult["refetch"];
  onAddAccountFromJson: (json: KeyringPair$Json) => void;
}

// A new trading key, made in this browser and added on chain by the funding wallet: the settlement
// pallet's `register` the first time, then `add_proxy` (pallet README), in one signature where the
// runtime has utility.batchAll and in two where it does not. Reviewed setup keeps the key locally
// before sending, so a lost response cannot discard access to a key that the chain installed.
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

      const { selectedWallet, mnemonic, name, password, importType, deviceApproval, resumeProxy } = addProxyArgs;
      if (!selectedWallet) throw new Error("Funding account not selected");

      const venue = venueService();
      const send = async (call: Extrinsic) => {
        const signed = await call.signAsync(selectedWallet.address, {
          signer: selectedWallet.signer,
        }).catch(() => { throw new VenueError({ kind: "invalid", reason: "wallet_declined", message: "The wallet did not confirm setup." }); });
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        addToTxQueue(signed);
        await handleTransaction(signed);
      };

      if (resumeProxy && !deviceApproval?.checkOnly) throw new Error("A saved setup can only be checked.");
      const pendingStore = deviceApproval ? deviceSetupStore(selectedWallet.address) : null;
      const proxy = (deviceApproval?.checkOnly ? pendingStore?.read()?.proxy : undefined) ?? resumeProxy ?? getAddressFromMnemonic(mnemonic);
      let pair = pairOrUndefined(wallet, proxy);
      if (deviceApproval) {
        const saved = pendingStore!;
        if (!pair) {
          if (resumeProxy || deviceApproval.checkOnly) throw new VenueError({ kind: "locked", message: "Restore this device's key before checking setup." });
          pair = wallet.addFromMnemonic(mnemonic, name, password).pair;
        }
        await saved.lock(async () => {
          const previous = saved.read();
          if (previous) {
            if (deviceApproval.checkOnly && previous.proxy !== proxy && !sameAccount(previous.proxy, proxy)) {
              throw new VenueError({ kind: "network", reason: "setup_pending", message: T.pending });
            }
            // Version 2 direct setup saves the signed hash before any send. Under
            // this same tab lock, no hash proves this local attempt never left.
            // Older records and sponsor requests do not provide that guarantee.
            const result = previous.version === 2 && previous.approval.mode === "direct" && !previous.transaction
              ? { state: "retry" as const, reason: "setup_not_sent" as const, transaction: undefined }
              : await venue.deviceSetup.check({ main: selectedWallet.address, proxy: previous.proxy, scope: previous.approval.scope }, previous.transaction);
            if (result.transaction) saved.write({ ...previous, transaction: result.transaction });
            if (deviceApproval.checkOnly) {
              if (result.state === "ready") { saved.clear(); return; }
              if (result.state === "retry") throw new SetupRetry(result.reason!);
            }
            // A fresh review may replace only a transaction whose outcome was verified now.
            if (result.state !== "retry" || deviceApproval.checkOnly) {
              throw new VenueError({ kind: "network", reason: "setup_pending", message: T.pending });
            }
          } else if (deviceApproval.checkOnly) {
            throw new VenueError({ kind: "network", reason: "setup_pending", message: T.pending });
          }
          // If local storage is blocked, stop before any request is sent.
          saved.write({ version: 2, proxy, approval: deviceApproval });
          const key = walletKey(selectedWallet.address, selectedWallet.signer);
          try {
            await venue.deviceSetup.register({ main: selectedWallet.address, proxy, scope: deviceApproval.scope }, {
              main: { ...key, sign: async (message) => {
                try { return await key.sign(message); }
                catch { throw new VenueError({ kind: "invalid", reason: "wallet_declined", message: "The wallet did not confirm setup." }); }
              } },
              mode: deviceApproval.mode, send: async (call, beforeBlock) => {
                const signed = await call.signAsync(selectedWallet.address, { signer: selectedWallet.signer })
                  .catch(() => { throw new VenueError({ kind: "invalid", reason: "wallet_declined", message: T.errors.wallet_declined }); });
                saved.write({ version: 2, proxy, approval: deviceApproval, transaction: {
                  hash: signed.hash.toHex(), beforeBlock: String(beforeBlock), callHex: signed.method.toHex(),
                  step: call.method.method === "register" ? "register" : "add",
                } });
                // No network submission until the signed identity is safely saved.
                addToTxQueue(signed);
                if (!venueConfig.ok) throw new VenueError({ kind: "config", message: T.errors.config });
                await sendSetupTransaction(signed, venueConfig.config.pallet);
              },
            });
          } catch (error) {
            // A known refusal before acceptance permits a fresh review. Uncertain writes stay saved.
            if (!saved.read()?.transaction && error instanceof VenueError &&
              ["bad_request", "bad_signature", "expired", "expiry_too_far", "below_sponsor_minimum", "too_many_keys", "rate_limited", "sponsor_unavailable", "wallet_declined", "not_found", "config", "invalid"].includes(error.reason ?? error.kind)) saved.clear();
            // A named error after submission is still uncertain unless finalization proved failure.
            else if (!(error instanceof SetupRetry)) throw new VenueError({ kind: "network", reason: "setup_pending", message: T.pending });
            throw error;
          }
          saved.clear();
        });
      } else {
        const add = await venue.calls.addProxy(proxy);
        if (await venue.registered(selectedWallet.address)) await send(add);
        else {
          const register = await venue.calls.register();
          const both = await venue.calls.batch([register, add]);
          for (const call of both ? [both] : [register, add]) await send(call);
        }
        pair = wallet.addFromMnemonic(mnemonic, name, password).pair;
      }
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
    onError: (error: Error, args) => {
      if (!args.deviceApproval) onError?.(error);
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
