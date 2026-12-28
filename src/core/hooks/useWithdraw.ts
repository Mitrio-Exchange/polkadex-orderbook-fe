import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { withdrawalRefused, withdrawalWhy, WITHDRAWAL_REQUEST_EVENT } from "@/lib/wallet/withdrawalRequests";
import { VenueError } from "@/venue/errors";
import { venueConfig } from "@/config/venue";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import type { TransferControl, TransferOutcome } from "@/lib/wallet/transferProgress";
import { venueService, walletKey } from "../utils/orderbookService/venue/service";
import { refreshFunds, useTrader } from "./venueQueries";

type WithdrawArgs = TransferControl & { asset: string; amount: string; checked?: readonly number[] };
export const useWithdraw = (readSaved = false) => {
  const queryClient = useQueryClient();
  const trader = useTrader();
  const { selectedAddresses: { mainAddress }, getSigner } = useProfile();
  const config = venueConfig.ok ? venueConfig.config : null;
  const identity = JSON.stringify([mainAddress, config?.genesisHash, config?.venueId, config?.pallet]);
  const enabled = readSaved && !!mainAddress;
  const saved = useQuery({
    queryKey: ["venue", "savedWithdrawals", identity], enabled, retry: false, networkMode: "always", gcTime: 0,
    queryFn: () => venueService().account(trader).withdrawalAttempts(),
  });
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["venue", "savedWithdrawals", identity] }); };
    window.addEventListener("storage", refresh);
    window.addEventListener(WITHDRAWAL_REQUEST_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(WITHDRAWAL_REQUEST_EVENT, refresh);
    };
  }, [enabled, identity, queryClient]);
  const { mutateAsync, status } = useMutation({
    retry: false,
    mutationFn: async ({ asset, amount, checked, onProgress, canSend }: WithdrawArgs): Promise<TransferOutcome> => {
      let sent = false;
      const live = () => { if (canSend && !canSend()) throw new Error(T.changed); };
      try {
        live();
        const reply = await venueService().account(trader).withdraw({ asset, amount, ...(checked ? { checked } : {}) }, walletKey(mainAddress, getSigner(mainAddress)), {
          beforeSign: () => { sent = false; live(); onProgress?.("wallet"); },
          beforeSend: () => { live(); onProgress?.("request"); sent = true; },
        });
        return reply.logged && reply.rejected === null && Number.isSafeInteger(reply.seq) && reply.seq > 0
          ? { state: "requested", seq: reply.seq } : { state: "unknown" };
      } catch (error) {
        // After an old request number the exchange may close before the second try. The first was
        // refused, and nothing else went out.
        const closed = error instanceof VenueError && error.reason === "withdrawal_preflight_closed";
        if (closed) onProgress?.("preparing");
        if (!sent || closed) throw error;
        if (!withdrawalRefused(error)) return { state: "unknown" };
        return withdrawalWhy(error) === "closed" ? { state: "refused", closed: true } : { state: "refused" };
      }
    },
    onSettled: () => { void refreshFunds(queryClient).catch(() => undefined); },
  });
  return { mutateAsync, loading: status === "pending", attempts: saved.data, reading: enabled && (saved.isPending || saved.isFetching), readFailed: enabled && saved.isError,
    resetSaved: async () => { await venueService().account(trader).resetWithdrawalAttempts(); await saved.refetch(); },
    retrySaved: async () => (await saved.refetch()).isSuccess };
};
