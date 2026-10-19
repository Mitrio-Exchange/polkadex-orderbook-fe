import { useReducer } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { signAndSendExtrinsic } from "@orderbook/core/helpers";

import { venueService } from "../../../utils/orderbookService/venue/service";
import { refreshFunds, useTrader } from "../../../hooks/venueQueries";
import { isClaimable } from "@/lib/wallet/claims";

import * as A from "./actions";
import * as T from "./types";
import { Provider } from "./context";
import { initialState, withdrawsReducer } from "./reducer";

/*
 * The second half of a withdrawal (venue api.md §7): each leaf of an accepted
 * snapshot is paid by the settlement pallet's `claim_withdrawal`, with the proof
 * the gateway serves this account. The chain this runtime runs has no batch
 * call, so a snapshot holding several of the account's leaves is several
 * transactions, each signed by the funding wallet, in turn.
 */
export const WithdrawsProvider: T.WithdrawsComponent = ({ children }) => {
  const [state, dispatch] = useReducer(withdrawsReducer, initialState);
  const queryClient = useQueryClient();
  const trader = useTrader();
  const settingsState = useSettingsProvider();

  const onFetchClaimWithdraw = async ({
    selectedWallet,
    sid,
    assetIds = [],
  }: T.OnFetchClaimWithdraw) => {
    try {
      if (!selectedWallet?.address)
        throw new Error("Funding account doesn't exists");

      settingsState.onHandleAlert(
        "Processing Claim Withdraw, please wait while the withdraw is processed and the block is finalized. This may take a few mins."
      );
      dispatch(A.withdrawsClaimFetch({ sid, assetIds }));

      const venue = venueService();
      const account = venue.account(trader);
      // Read again rather than trusted from the list: a lane may have changed since it was drawn.
      const leaves = (await account.withdrawals()).filter(
        (w) => w.snapshot_id === sid && w.index !== undefined && isClaimable(w.status)
      );
      if (leaves.length === 0)
        throw new Error("Nothing in this snapshot can be claimed now. Its status says why.");

      const api = await venue.connection().isReady;
      for (const leaf of leaves) {
        const call = await account.claim({ snapshotId: sid, index: leaf.index! });
        const res = await signAndSendExtrinsic(
          api,
          call,
          { signer: selectedWallet.signer },
          selectedWallet.address,
          true
        );
        if (!res.isSuccess) throw new Error("Claim Withdraw failed");
      }

      dispatch(A.withdrawsClaimData({ sid }));
      // TODO?: Check delay
      // for ux
      setTimeout(() => {
        settingsState.onHandleAlert(
          "Congratulations! You have successfully withdrawn your assets to your funding account."
        );

        dispatch(A.withdrawClaimReset());
      }, 3000);
    } catch (error) {
      dispatch(A.withdrawClaimCancel(sid));
      settingsState.onHandleError((error as Error)?.message ?? error);
      dispatch(A.withdrawsError((error as Error)?.message ?? error));
    } finally {
      await refreshFunds(queryClient);
    }
  };

  return (
    <Provider
      value={{
        ...state,
        onFetchClaimWithdraw,
      }}
    >
      {children}
    </Provider>
  );
};
