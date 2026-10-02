import { useMutation } from "@tanstack/react-query";
import { useUserAccounts } from "@aksumite/react-providers";
import {
  createCancelAllPayload,
  isValidAddress,
  signPayload,
} from "@orderbook/core/helpers";
import { Codec } from "@polkadot/types/types";

import { engineOrderbookService } from "../utils/orderbookService";
import { useSettingsProvider } from "../providers/public/settings";
import { useProfile } from "../providers/user/profile";
import { useNativeApi } from "../providers/public/nativeApi";
import { signRawOrThrow } from "../helpers/rawSigningPayload";
import { pairOrUndefined } from "../helpers/keyringPair";

export const useCancelAllOrders = () => {
  const { wallet } = useUserAccounts();
  const { onHandleError, onHandleAlert, onHandleInfo } = useSettingsProvider();
  const {
    selectedAddresses: { mainAddress, tradeAddress },
    getSigner,
  } = useProfile();
  const { api } = useNativeApi();

  return useMutation({
    mutationFn: async ({ market }: { market: string }) => {
      if (!api?.isConnected)
        throw new Error("You are not connected to blockchain");

      onHandleInfo?.("Cancelling orders...");

      // Check if the orders needs to be cancelled by the extension
      const isSignedByExtension =
        tradeAddress?.trim().length === 0 || mainAddress === tradeAddress;

      const signingPayload = createCancelAllPayload(
        api,
        market,
        mainAddress,
        tradeAddress,
        isSignedByExtension
      );

      let signature: { Sr25519: string };

      if (isSignedByExtension) {
        const result = await signRawOrThrow(
          getSigner(mainAddress),
          mainAddress,
          market
        );
        signature = { Sr25519: result.signature.slice(2) };
      } else {
        const keyringPair = pairOrUndefined(wallet, tradeAddress);

        if (!isValidAddress(tradeAddress) || !keyringPair)
          throw new Error("Invalid trading account");

        if (keyringPair?.isLocked)
          throw new Error("Please unlock your account first");

        signature = signPayload(api, keyringPair, signingPayload as Codec);
      }

      const payload = JSON.stringify({
        CancelAll: [signingPayload, signature],
      });
      await engineOrderbookService.operation.cancelAll({
        payload,
        token: tradeAddress,
      });
    },
    onError: (error: Error) => onHandleError?.(error.message),
    onSuccess: () => onHandleAlert(`Orders cancelled`),
  });
};
