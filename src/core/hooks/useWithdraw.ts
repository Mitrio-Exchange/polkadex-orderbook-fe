import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { VenueError, definiteOrderFailure } from "@/venue/errors";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import type { TransferControl, TransferOutcome } from "@/lib/wallet/transferProgress";
import { venueService, walletKey } from "../utils/orderbookService/venue/service";
import { refreshFunds, useTrader } from "./venueQueries";

type WithdrawArgs = TransferControl & { asset: string; amount: string };
export const useWithdraw = () => {
  const queryClient = useQueryClient();
  const trader = useTrader();
  const { selectedAddresses: { mainAddress }, getSigner } = useProfile();
  const { mutateAsync, status } = useMutation({
    retry: false,
    mutationFn: async ({ asset, amount, onProgress, canSend }: WithdrawArgs): Promise<TransferOutcome> => {
      let sent = false;
      const live = () => { if (canSend && !canSend()) throw new Error(T.changed); };
      try {
        live();
        const reply = await venueService().account(trader).withdraw({ asset, amount }, walletKey(mainAddress, getSigner(mainAddress)), {
          beforeSign: () => { sent = false; live(); onProgress?.("wallet"); },
          beforeSend: () => { live(); onProgress?.("request"); sent = true; },
        });
        return reply.logged && !reply.rejected && Number.isSafeInteger(reply.seq)
          ? { state: "requested", seq: reply.seq } : { state: "unknown" };
      } catch (error) {
        if (!sent) throw error;
        const refused = error instanceof VenueError && error.endpoint === "POST /v1/withdrawals" &&
          (definiteOrderFailure(error.kind) || error.kind === "withdrawals_closed" || error.kind === "bad_withdrawal");
        return { state: refused ? "refused" : "unknown" };
      }
    },
    onSettled: () => { void refreshFunds(queryClient).catch(() => undefined); },
  });
  return { mutateAsync, loading: status === "pending" };
};
