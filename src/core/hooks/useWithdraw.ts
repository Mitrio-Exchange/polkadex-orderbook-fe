import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { venueService, walletKey } from "../utils/orderbookService/venue/service";
import { withdrawAcceptedMessage } from "@/lib/wallet/claims";

import { refreshFunds, useTrader } from "./venueQueries";

type WithdrawArgs = {
  asset: string;
  /** A decimal string, never a number: an amount is cut to the asset's places, never rounded. */
  amount: string;
};

// venue api.md §5.3: the main account signs the request, here through the funding wallet, with the
// account's next nonce, read through the trading key's session stored for the tab; the trading key
// is not unlocked for it.
export const useWithdraw = () => {
  const queryClient = useQueryClient();
  const trader = useTrader();
  const {
    selectedAddresses: { mainAddress },
    getSigner,
  } = useProfile();
  const { onHandleAlert, onHandleError } = useSettingsProvider();

  const { mutateAsync, status } = useMutation({
    mutationFn: async ({ asset, amount }: WithdrawArgs) => {
      await venueService()
        .account(trader)
        .withdraw({ asset, amount }, walletKey(mainAddress, getSigner(mainAddress)));
    },
    onSettled: () => refreshFunds(queryClient),
    onError: (error) => {
      const errorMessage =
        error instanceof Error ? error.message : String(error ?? "");
      onHandleError(errorMessage);
    },
    onSuccess: () =>
      /*
        The request is logged and the trading balance debited; the funds reach
        the funding account only when the user claims the withdrawal once its
        snapshot is accepted, which is a second action and a real extrinsic.
        The copy has one home, covered by claims.test.ts.
      */
      onHandleAlert(withdrawAcceptedMessage()),
  });

  return { mutateAsync, loading: status === "pending" };
};
