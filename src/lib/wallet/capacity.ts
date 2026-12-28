/**
 * How much of a coin on another network can be sent, and which limit is stopping you.
 *
 * Moves between the wallet and the exchange have their own rule in exactCapacity.ts, in whole
 * units. Both follow UX learnings 5.11: one module holds each rule, every caller asks it, and when
 * several limits share a gate the message names the one that bound and the number that would work.
 * The sentences are BRIDGE's (src/copy/bridge.ts).
 */

import BigNumber from "bignumber.js";
import { BRIDGE } from "@/copy/bridge";

export type Capacity =
  /** Nothing can be moved, and this is the constraint that bound. */
  | { movable: false; reason: string }
  /** `max` is null when a balance was unknown - do not block on a failed read. */
  | { movable: true; max: number | null };

/**
 * Trim to 8 decimal places, downwards, without letting binary noise cost a
 * whole unit.
 *
 * FLOORING IS THE RIGHT DIRECTION: a maximum that overstates by even one unit
 * produces an amount the chain rejects, and the user has no way to know why.
 *
 * BUT PLAIN FLOORING IS WRONG BY A UNIT. `0.148 - 0.004` is
 * `0.14399999999999998` in binary, so `n * 1e8` is `14399999.999999998` and
 * `Math.floor` yields `0.14399999`. That is a correct floor of the float and a
 * misleading answer for a person - "0.14399999" in a Max button reads as
 * broken, and it is a unit short of what they can actually move.
 *
 * The 1e-6 tolerance absorbs that noise. It is six orders of magnitude smaller
 * than the precision being kept, so it cannot lift a genuine value across a
 * unit boundary; it only cancels the error introduced by the subtraction
 * immediately before it.
 */
const round = (n: number): number => Math.floor(n * 1e8 + 1e-6) / 1e8;

/**
 * How much of a bridged asset can actually be sent.
 *
 * An EVM chain keeps no minimum balance in an account, but its gas comes out of the
 * NATIVE balance, which is the same balance being bridged when the asset is native.
 *
 * THE BUG THIS FIXES (UX learnings 7.7)
 * MM's bridge had a Max button doing `setAmount(String(balance))` and a check of
 * `amount > balance`. For a native asset those are the same balance gas comes
 * from, so pressing Max produced an amount that PASSED validation and then
 * failed on chain for insufficient gas. The handover records the identical
 * failure: "bridging your whole ETH balance passed the check (balance >= fee)
 * and then failed on chain".
 *
 * The asymmetry is why it survived: the code was written for the USDC route,
 * where the bridged asset and the gas currency differ and the omission is
 * invisible.
 *
 * NOTE ON THE OTHER HALF OF 7.7
 * That rule also governs a "left after" figure, which must subtract what LEAVES
 * and not the reserve that STAYS. This function answers SUFFICIENCY, so the
 * reserve belongs in it. If a remaining-balance line is ever added to these
 * screens it must not reuse this - see `remainingAfter` below.
 */
export const bridgeCapacity = ({
  coin = "coins",
  places = 8,
  assetIsGasCurrency,
  assetBalance,
  gasBalance,
  gas,
  coinFee = 0,
  most = null,
}: {
  coin?: string;
  places?: number;
  /** True when bridging the chain's native token, e.g. ETH on Ethereum. */
  assetIsGasCurrency: boolean;
  assetBalance: number | null;
  /** Native balance that pays gas. Same number as assetBalance when native. */
  gasBalance: number | null;
  /** Estimated gas, in the native token. Null when we cannot quote it. */
  gas: number | null;
  /** The bridge's own fee, paid on top in the coin that is sent. */
  coinFee?: number;
  /** The most that can be paid out on the other side today, or null without a limit. */
  most?: number | null;
}): Capacity => {
  if (assetBalance === null) return { movable: true, max: null };

  if (assetBalance <= 0) return { movable: false, reason: BRIDGE.empty(coin) };
  // Gas cannot be reserved safely without a quote for the native coin.
  if (assetIsGasCurrency && gas === null) return { movable: true, max: null };
  if (!assetIsGasCurrency && gas !== null && gasBalance !== null && gasBalance < gas) {
    return { movable: false, reason: BRIDGE.feeShort(new BigNumber(gas).toFixed(), new BigNumber(gasBalance).toFixed()) };
  }

  if (coinFee > 0 && new BigNumber(assetBalance).lte(coinFee)) {
    return { movable: false, reason: BRIDGE.feeUsesAll(new BigNumber(coinFee).toFixed(), new BigNumber(assetBalance).toFixed(), coin) };
  }

  const reserve = new BigNumber(assetIsGasCurrency ? gas ?? 0 : 0).plus(coinFee);
  const available = new BigNumber(assetBalance).minus(reserve);
  if (available.lte(0)) {
    return { movable: false, reason: BRIDGE.noSpare(new BigNumber(reserve).toFixed(), new BigNumber(assetBalance).toFixed()) };
  }
  const max = BigNumber.min(available, most ?? available).decimalPlaces(Math.min(8, places), BigNumber.ROUND_DOWN).toNumber();
  return { movable: true, max: max > 0 ? max : null };
};

/**
 * What will be left afterwards.
 *
 * DELIBERATELY NOT DERIVED FROM THE CAPACITY FUNCTIONS. UX learnings 7.7: a
 * remaining-balance figure has exactly one definition, `balance - what leaves`.
 * The existential deposit and any gas reserve STAY, so they must not appear
 * here; the amount being sent LEAVES, so it must.
 *
 * OFE's bridge computed `balance - fee - existential` and omitted the amount.
 * Two errors pointing opposite ways, which partly cancelled - that is why it
 * passed review and took two separate reports to characterise.
 */
export const remainingAfter = ({
  balance,
  amountLeaving,
  costLeaving,
}: {
  balance: number | null;
  amountLeaving: number;
  /** Fee or gas, only if it is paid FROM this balance. */
  costLeaving: number;
}): number | null =>
  balance === null ? null : round(balance - amountLeaving - costLeaving);
