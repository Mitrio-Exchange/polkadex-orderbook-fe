import { useCallback, useReducer, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { sendRemoval as sendFinalizedCall } from "../../../utils/orderbookService/venue/removalSubmission";
import { transferDeadline } from "../../../utils/orderbookService/venue/transferDeadline";

import { venueService } from "../../../utils/orderbookService/venue/service";
import { refreshFunds, useTrader } from "../../../hooks/venueQueries";
import { sameAccount } from "@/venue/codec";
import { venueConfig } from "@/config/venue";
import { assertCollectionReview, COLLECTION_FEE_AGE, prepareCollection, type CollectionTarget } from "../../../utils/orderbookService/venue/collectionFee";
import { COLLECT } from "@/copy/collect";

import * as A from "./actions";
import * as T from "./types";
import { Provider } from "./context";
import { initialState, withdrawsReducer } from "./reducer";

function collectionMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message === COLLECT.quoteChanged ? COLLECT.quoteChanged : fallback;
}

/*
 * The second half of a withdrawal (venue api.md §7): each leaf of an accepted
 * snapshot is paid by the settlement pallet's `claim_withdrawal`, with the proof
 * the gateway serves this account. The chain this runtime runs has no batch
 * call, so a snapshot holding several of the account's leaves is several
 * transactions, each signed by the funding wallet, in turn.
 *
 * Every message the user sees comes from COLLECT (review of sprint 2): it said
 * "Processing Claim Withdraw ... the block is finalized" and "withdrawn your
 * assets to your funding account", all on UX.md 6.1's never-say list.
 */
export const WithdrawsProvider: T.WithdrawsComponent = ({ children }) => {
  const [state, dispatch] = useReducer(withdrawsReducer, initialState);
  const queryClient = useQueryClient();
  const trader = useTrader();
  const settingsState = useSettingsProvider();

  const current = useRef(trader);
  current.current = trader;
  const active = useRef(new Set<string>());
  const prepare = useCallback((target: CollectionTarget) => {
    if (!venueConfig.ok || !sameAccount(target.main, trader.mainAddress)) throw Error(COLLECT.quoteChanged);
    const venue = venueService();
    return prepareCollection(venueConfig.config, venue.connection().isReady, venue.account(trader), target);
  }, [trader]);
  const onQuoteClaimFee = useCallback(async (target: CollectionTarget) => {
    try { return (await prepare(target)).review; }
    catch (error) { throw Error(collectionMessage(error, COLLECT.quoteFailed)); }
  }, [prepare]);

  const onFetchClaimWithdraw = async ({ selectedWallet, sid, assetIds = [], review, isCurrent }: T.OnFetchClaimWithdraw) => {
    const key = JSON.stringify([trader.mainAddress, sid]);
    if (active.current.has(key)) return;
    active.current.add(key);
    let completed = 0;
    let fallback: string = COLLECT.quoteFailed;
    const checkWallet = () => {
      if (!selectedWallet?.address || !review || sid !== review.snapshotId ||
        !sameAccount(selectedWallet.address, review.main) || !sameAccount(current.current.mainAddress, review.main) ||
        (isCurrent && !isCurrent())) throw Error(COLLECT.quoteChanged);
    };
    try {
      if (!review || !selectedWallet) throw Error(COLLECT.quoteFailed);
      checkWallet();
      dispatch(A.withdrawsClaimFetch({ sid, assetIds }));
      const target = { main: selectedWallet.address, sid, leaves: review.leaves };
      const first = await prepare(target);
      for (let i = 0; i < target.leaves.length; i++) {
        checkWallet();
        const batch = i === 0 ? first : await prepare({ ...target, leaves: [target.leaves[i]] });
        checkWallet();
        assertCollectionReview(review, batch.review, Date.now(), i === 0 ? undefined : i);
        fallback = COLLECT.failed;
        const signed = await transferDeadline(() => batch.calls[0].signAsync(selectedWallet.address,
          { signer: selectedWallet.signer, tip: 0 }), Math.max(1, review.quotedAt + COLLECTION_FEE_AGE - Date.now()));
        checkWallet();
        assertCollectionReview(review, batch.review, Date.now(), i === 0 ? undefined : i);
        if (signed.method.toHex() !== batch.review.methods[0]) throw Error(COLLECT.quoteChanged);
        fallback = COLLECT.uncertain;
        const receipt = await sendFinalizedCall(signed);
        if (receipt === "failed") fallback = COLLECT.failed;
        if (receipt !== "finalized") throw Error(fallback);
        completed++;
      }
      dispatch(A.withdrawsClaimData({ sid }));
      settingsState.onHandleAlert(COLLECT.checkedCall);
    } catch (error) {
      dispatch(A.withdrawClaimCancel(sid));
      // Wallet and node errors may include private details. Only show known copy.
      const message = completed ? COLLECT.partial : collectionMessage(error, fallback);
      settingsState.onHandleError(message);
      dispatch(A.withdrawsError(message));
    } finally {
      active.current.delete(key);
      await refreshFunds(queryClient);
    }
  };

  return (
    <Provider
      value={{
        ...state,
        onQuoteClaimFee,
        onFetchClaimWithdraw,
      }}
    >
      {children}
    </Provider>
  );
};
