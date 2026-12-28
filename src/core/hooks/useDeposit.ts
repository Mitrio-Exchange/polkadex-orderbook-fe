import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ExtensionAccount } from "@aksumite/react-providers";
import { venueConfig } from "@/config/venue";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { ADD_FUNDS } from "@/copy/addFunds";
import { DepositMinimumError, type TransferControl } from "@/lib/wallet/transferProgress";
import { venueService } from "../utils/orderbookService/venue/service";
import { floorUnits, unitsText } from "../utils/orderbookService/venue/units";
import { readLocalDepositLimit } from "../utils/orderbookService/venue/localDepositLimit";
import { readHalted } from "../utils/orderbookService/venue/halt";
import { sendDeposit } from "../utils/orderbookService/venue/depositSubmission";
import { transferDeadline } from "../utils/orderbookService/venue/transferDeadline";
import { refreshFunds } from "./venueQueries";

type DepositArgs = TransferControl & {
  onBroadcast?: (hash: string) => void;
  amount: string | number;
  asset: Record<string, string | null>;
  account: ExtensionAccount;
  tokenFeeId?: string;
};

// A finalized deposit event and a trading-node update are different observations.
export const useDeposit = () => {
  const queryClient = useQueryClient();
  const { mutateAsync, status } = useMutation({
    retry: false,
    mutationFn: async ({ asset, amount, account, onProgress, canSend, onBroadcast }: DepositArgs) => {
      const live = () => { if (canSend && !canSend()) throw new Error(T.changed); };
      live();
      if (!account?.address?.trim()) throw new Error(ADD_FUNDS.connect);
      if (!venueConfig.ok) throw new Error(T.notReady);
      const config = venueConfig.config;
      const venue = venueService();
      const id = String(asset?.id ?? "");
      return venue.depositRecovery(account.address).start(async () => {
        const { call, units, held, anchor } = await transferDeadline(async signal => {
          const held = (await venue.markets()).assets.find(a => a.id === id);
          signal.throwIfAborted(); live();
          if (!held || !held.ticker.trim() || !Number.isInteger(held.decimal) || held.decimal < 0 || held.decimal > 38)
            throw new Error(ADD_FUNDS.coinDetails);
          const units = floorUnits(amount, held.decimal);
          if (!units) throw new Error(ADD_FUNDS.precise);
          const api = await venue.connection().isReady;
          signal.throwIfAborted(); live();
          if (api.genesisHash.toHex().toLowerCase() !== config.genesisHash.toLowerCase()) throw new Error(T.notReady);
          // The network refuses a deposit during a halt, and the wallet still pays its fee.
          if (await readHalted(async () => api, config.pallet)) throw new Error(ADD_FUNDS.halted);
          signal.throwIfAborted(); live();
          if (id !== "native") {
            const limit = await readLocalDepositLimit(api, account.address, id, signal);
            signal.throwIfAborted(); live();
            if (limit.blocked === "minimum") throw new DepositMinimumError(unitsText(limit.minimum, held.decimal), held.ticker);
            if (limit.blocked === "empty") throw new Error(ADD_FUNDS.noCoins);
            if (limit.blocked) throw new Error(L[limit.blocked]);
            if (units > limit.max) throw new Error(L.changed);
          }
          const anchor = await venue.depositAnchor(signal);
          signal.throwIfAborted(); live();
          const call = await venue.calls.deposit(id, units);
          signal.throwIfAborted();
          return { call, units, held, anchor };
        }, 10_000);
        live(); onProgress?.("wallet");
        const signed = await call.signAsync(account.address, { signer: account.signer });
        // A wallet can answer after the user left or selected another account.
        live();
        const hash = signed.hash.toHex();
        return { ...anchor, hash, assetId: id, units: units.toString(), decimals: held.decimal, ticker: held.ticker,
          send: () => { live(); onBroadcast?.(hash); onProgress?.("network");
            return sendDeposit(signed, { main: account.address, assetId: id, units: units.toString(), pallet: config.pallet }); },
        };
      }, canSend);
    },
    // A failed balance refresh must not rewrite a known transaction outcome.
    onSettled: () => {
      void Promise.all([
        refreshFunds(queryClient),
        queryClient.invalidateQueries({ queryKey: ["localDepositLimit"] }),
      ]).catch(() => undefined);
    },
  });
  return { mutateAsync, loading: status === "pending" };
};
