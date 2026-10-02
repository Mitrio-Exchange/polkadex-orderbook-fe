import { useMutation } from "@tanstack/react-query";
import { useNativeApi } from "@orderbook/core/providers/public//nativeApi";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";
import {
  createWithdrawSigningPayload,
  signPayload,
  isValidAddress,
} from "@orderbook/core/helpers";
import { useUserAccounts } from "@aksumite/react-providers";
import { KeyringPair } from "@polkadot/keyring/types";
import { Codec } from "@polkadot/types/types";

import { engineOrderbookService } from "../utils/orderbookService";
import { withdrawAcceptedMessage } from "@/lib/wallet/claims";
import { signRawOrThrow } from "../helpers/rawSigningPayload";
import { pairOrUndefined } from "../helpers/keyringPair";

type WithdrawArgs = {
  asset: string;
  /** A decimal string, never a number - see createWithdrawHelpers.ts. */
  amount: string;
};

export const useWithdraw = () => {
  const {
    selectedAddresses: { mainAddress, tradeAddress },
    getSigner,
  } = useProfile();
  const { api } = useNativeApi();
  const { onHandleAlert, onHandleError } = useSettingsProvider();
  const { wallet } = useUserAccounts();

  const { mutateAsync, status } = useMutation({
    mutationFn: async ({ asset, amount }: WithdrawArgs) => {
      if (!api || !api?.isConnected)
        throw new Error("You are not connected to blockchain");

      // Check if the withdrawal needs to be signed by the extension
      const isSignedByExtension =
        tradeAddress?.trim().length === 0 || mainAddress === tradeAddress;

      const signingPayload = createWithdrawSigningPayload(
        {
          asset,
          amount,
        },
        api,
        isSignedByExtension
      );

      let signature: { Sr25519: string };

      if (isSignedByExtension) {
        // signRawOrThrow, never a literal: Enkrypt rejects a payload without
        // type "bytes" (see helpers/rawSigningPayload.ts).
        const result = await signRawOrThrow(
          getSigner(mainAddress),
          mainAddress,
          JSON.stringify(signingPayload)
        );
        signature = { Sr25519: result.signature.slice(2) };
      } else {
        const keyringPair = pairOrUndefined(wallet, tradeAddress);

        if (!isValidAddress(tradeAddress) || !keyringPair)
          throw new Error("Invalid trading account");

        if (keyringPair?.isLocked)
          throw new Error("Please unlock your account first");

        signature = signPayload(
          api,
          keyringPair as KeyringPair,
          api.createType("WithdrawPayload", signingPayload) as Codec
        );
      }
      const proxy = isSignedByExtension ? mainAddress : tradeAddress;
      await engineOrderbookService.operation.withdraw({
        address: proxy,
        payload: [
          mainAddress,
          proxy,
          { ...signingPayload, asset_id: { asset } },
          signature,
        ],
      });
    },
    onError: (error) => {
      const errorMessage =
        error instanceof Error ? error.message : String(error ?? "");
      onHandleError(errorMessage);
    },
    onSuccess: () =>
      /*
        THIS USED TO SAY THE FUNDS "will be credited in a few minutes". They are
        not, and they cannot be: this mutation posts a signed payload to the
        matching engine, which QUEUES the withdrawal into a snapshot. The money
        is released only when the user submits `ocex.claimWithdraw(sid)`, which
        is a second action and a real extrinsic.

        The old sentence described an outcome nothing in the system was going to
        produce, to the person least able to tell - someone watching for money
        that has just left one balance and not yet arrived in the other. UX
        learnings 5.11: name the constraint that actually binds. Here it binds on
        an action the USER still has to take, so the sentence has to say so.

        Imported rather than written here so the claim copy has one home and is
        covered by claims.test.ts. Core carries no other `@/` import by
        convention, and this is the deliberate exception: the alternative is the
        same sentence in two files, which is how they come to disagree.
      */
      onHandleAlert(withdrawAcceptedMessage()),
  });

  return { mutateAsync, loading: status === "pending" };
};
