import { exactFundingAmount } from "./fundingDraft";
import type { SubmittableExtrinsic } from "@polkadot/api/types";
import type { ISubmittableResult } from "@polkadot/types/types";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";
import { assetArg, palletKey } from "@orderbook/core/utils/orderbookService/venue/chain";
import { textUnits } from "@orderbook/core/utils/orderbookService/venue/units";
import { venueConfig } from "@/config/venue";

/**
 * Build the settlement pallet's `deposit` WITHOUT signing or submitting it.
 *
 * WHY THIS EXISTS SEPARATELY FROM THE ONE useDeposit SENDS
 * `useDeposit` builds the same call and signs it at once, so it cannot be
 * reused to ask "what would this cost?" - pricing a transfer would pop a
 * signature prompt. `paymentInfo` needs only an unsigned extrinsic, so this
 * builds one and stops.
 *
 * THE ENCODING MUST MATCH THE ONE THAT ACTUALLY GETS SUBMITTED, or the quote
 * prices a different call than the user sends: the asset as the pallet's
 * `AssetId`, and the exact amount in the asset's smallest units. This form
 * rejects subunit amounts; it never prices a silently truncated amount.
 *
 * Returns null rather than throwing when the chain, the venue's settings or the
 * asset are not ready yet. `useTransactionFee` is disabled in that state anyway,
 * and a throw inside a `useMemo` factory would take the page down for a
 * condition that is normal during load.
 */
export const depositExtrinsic = ({
  api,
  assetId,
  amount,
}: {
  api: { tx?: Record<string, Record<string, unknown> | undefined> } | null | undefined;
  assetId: string;
  amount: string | null;
}): SubmittableExtrinsic<"promise", ISubmittableResult> | null => {
  if (!venueConfig.ok || !assetId || !amount) return null;
  const deposit = api?.tx?.[palletKey(venueConfig.config.pallet)]?.deposit as
    | ((asset: unknown, units: string) => unknown)
    | undefined;
  const asset = venueService().loadedAsset(assetId);
  const units = asset && exactFundingAmount(amount, asset.decimal) ? textUnits(amount, asset.decimal) : null;
  if (!deposit || !units) return null;
  return deposit(assetArg(assetId), units.toString()) as SubmittableExtrinsic<"promise", ISubmittableResult>;
};
