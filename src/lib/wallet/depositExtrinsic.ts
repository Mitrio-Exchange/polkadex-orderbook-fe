import BigNumber from "bignumber.js";

import { UNIT_BN } from "@orderbook/core/constants";

/**
 * Build the `ocex.deposit` extrinsic WITHOUT signing or submitting it.
 *
 * WHY THIS EXISTS SEPARATELY FROM THE ONE IN writeStrategy
 * `writeStrategy.deposit()` builds the same call and then immediately
 * `signAsync`s it, so it cannot be reused to ask "what would this cost?" -
 * pricing a transfer would pop a signature prompt. `paymentInfo` needs only an
 * unsigned extrinsic, so this builds one and stops.
 *
 * THE ENCODING MUST MATCH THE ONE THAT ACTUALLY GETS SUBMITTED, or the quote
 * prices a different call than the user sends. The rules, copied deliberately
 * rather than approximated:
 *
 *   - human units multiplied by UNIT_BN (10^12),
 *   - through BigNumber, because a JS float carries binary noise
 *     (0.1 + 0.2 -> 0.30000000000000004) and `Compact<u128>` rejects anything
 *     with a decimal point or an exponent,
 *   - ROUND_FLOOR, never round: rounding up by one planck makes an amount that
 *     was exactly the available balance fail on chain.
 *
 * Returns null rather than throwing when the api or asset is not ready yet.
 * `useTransactionFee` is disabled in that state anyway, and a throw inside a
 * `useMemo` factory would take the page down for a condition that is normal
 * during load.
 */
export const depositExtrinsic = ({
  api,
  assetId,
  amount,
}: {
  api: { tx?: { ocex?: { deposit?: (asset: string, amount: string) => unknown } } } | null | undefined;
  assetId: string;
  amount: number;
}): never => {
  const deposit = api?.tx?.ocex?.deposit;
  if (!deposit || !assetId || !Number.isFinite(amount) || amount <= 0) {
    return null as never;
  }

  const amountStr = new BigNumber(amount)
    .multipliedBy(UNIT_BN)
    .integerValue(BigNumber.ROUND_FLOOR)
    .toFixed(0);

  return deposit(assetId, amountStr) as never;
};
