import type { ExtensionAccount } from "@aksumite/react-providers";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useProfile } from "../providers/user/profile";
import { venueService } from "../utils/orderbookService/venue/service";
import type { MutateHookProps } from "./types";
import { refreshAccounts } from "./venueQueries";
import { removalQueryKey, useRemovalCompletion } from "./useDeviceRemovalRecovery";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { useRef } from "react";
import { sameAccount } from "@/venue/codec";
import type { RemovalFeeQuote } from "@/lib/account/removalFee";

export type RemoveProxyAccountArgs = { proxy: string; selectedWallet?: ExtensionAccount; review: RemovalFeeQuote };

// Remove permission only. Local keys and backups require separate, explicit deletion.
export function useRemoveProxyAccount(props: MutateHookProps = {}) {
  const client = useQueryClient();
  const { selectedAddresses: { mainAddress } } = useProfile();
  const complete = useRemovalCompletion();
  const current = useRef(mainAddress);
  current.current = mainAddress;
  const stillSelected = (main: string) => { try { return sameAccount(current.current, main); } catch { return false; } };
  const mutation = useMutation({
    mutationFn: async ({ proxy, selectedWallet, main, review }: RemoveProxyAccountArgs & { main: string }) => {
      if (!selectedWallet) throw new Error(T.wrongWallet);
      return venueService().deviceRemoval(main).start(proxy, selectedWallet, review);
    },
    onSuccess: (result) => { complete(result); if (result.state === "confirmed" && stillSelected(result.main)) props.onSuccess?.(T.confirmed); },
    onError: (error, job) => { if (stillSelected(job.main)) props.onError?.(error); },
    onSettled: async (_result, _error, job) => {
      await Promise.all([client.invalidateQueries({ queryKey: removalQueryKey(job.main) }), refreshAccounts(client)]);
    },
  });
  return { ...mutation, mutateAsync: (args: RemoveProxyAccountArgs) => mutation.mutateAsync({ ...args, main: mainAddress }) };
}
