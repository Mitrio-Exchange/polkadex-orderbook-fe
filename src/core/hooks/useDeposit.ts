import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ExtensionAccount,
  useTransactionManager,
} from "@aksumite/react-providers";

import { useSettingsProvider } from "../providers/public/settings";
import { handleTransaction } from "../helpers";
import { venueService } from "../utils/orderbookService/venue/service";
import { floorUnits } from "../utils/orderbookService/venue/units";

import { refreshFunds } from "./venueQueries";

type DepositArgs = {
  amount: string | number;
  asset: Record<string, string | null>;
  account: ExtensionAccount;
  tokenFeeId?: string;
};

// The settlement pallet's `deposit`, signed by the funding wallet; the venue credits it once the
// chain has finalised it (venue api.md §11).
export const useDeposit = () => {
  const queryClient = useQueryClient();
  const { onHandleError, onHandleInfo, onHandleAlert } = useSettingsProvider();
  const { addToTxQueue } = useTransactionManager();

  const { mutateAsync, status } = useMutation({
    mutationFn: async ({ asset, amount, account }: DepositArgs) => {
      if (!account?.address?.trim()) throw new Error("Invalid account");

      const venue = venueService();
      const id = String(asset?.id ?? "");
      const held = (await venue.markets()).assets.find((a) => a.id === id);
      if (!held) throw new Error(`${id || "That asset"} is not an asset this venue takes`);
      const units = floorUnits(amount, held.decimal);
      if (!units) throw new Error(`Enter an amount of ${held.ticker} above zero`);

      onHandleInfo?.("Processing Deposit...");
      const call = await venue.calls.deposit(id, units);
      const signed = await call.signAsync(account.address, { signer: account.signer });
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      addToTxQueue(signed);
      await handleTransaction(signed);
    },
    onSettled: () => refreshFunds(queryClient),
    onError: (error) => {
      const errorMessage =
        error instanceof Error ? error.message : String(error ?? "");
      onHandleError(errorMessage);
    },
    onSuccess: () =>
      onHandleAlert(
        "Congratulations! You have successfully deposited assets to your trading account."
      ),
  });

  return { mutateAsync, loading: status === "pending" };
};
