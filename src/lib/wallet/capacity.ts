/**
 * How much can actually be moved, and which limit is stopping you.
 *
 * WHY THIS IS ONE MODULE (UX learnings 5.11, third rule)
 * OFE had a form validating against a hardcoded `ESTIMATED_FEE = 0.02` while the
 * confirmation modal used the real quoted fee and ignored the amount entirely.
 * Two components enforcing two versions of one chain rule is how they come to
 * disagree. The rule lives here once and every caller asks it.
 *
 * THE MISTAKE THIS IS BUILT TO AVOID (5.11, first rule)
 * OFE gated on `walletBalance < fee + existential` and, when it failed, said:
 * "Your balance is not enough to pay the fee." A new user holding exactly 1 PDEX
 * met that message while the fee was 0.0128 - easily payable. What they could
 * not do was keep the 1 PDEX the chain requires an account to hold. So the app
 * named the wrong constraint, at the most valuable moment in the funnel, to the
 * person guaranteed to hit it.
 *
 * When several constraints share a gate, the message must name the one that
 * actually bound and state the number that would work.
 *
 * THE CHAIN'S FIGURES ARE READ, NOT WRITTEN DOWN
 *   - The existential deposit comes from the runtime constant
 *     (pallet_balances `ExistentialDeposit`) through the caller: 10^9 units,
 *     0.001 of the native token, on the venue's testnet. It was 1 PDEX on the
 *     chain where 5.11 was found. An account holding less is reaped.
 *   - There is no conversion pool, so fees are payable in the native token only.
 *
 * ONE ASSUMPTION, FLAGGED RATHER THAN HIDDEN
 * Both transfer directions are assumed to draw their fee from the funding
 * account's native token. If that is wrong for the trading -> funding leg,
 * this module is the only place to change.
 *
 * Import-free.
 */

export type CapacityInput = {
  /** The asset being moved. */
  isNative: boolean;
  /** Balance of that asset on the side being spent. Null when unknown. */
  sourceBalance: number | null;
  /** The native token held by the funding account, which is what pays fees. */
  nativeBalance: number | null;
  /**
   * The network fee in the native token, or NULL when it cannot be quoted.
   *
   * NULL IS NOT ZERO, AND THIS IS THE WHOLE POINT OF THE TYPE. The quote comes
   * from `useTransactionFee`, which returns `fee: 0` while loading and on
   * failure. Passing that straight through would make an unavailable quote look
   * free, and a fee of zero reserves nothing - so the maximum would be the
   * entire balance, the amount would fail on chain, and the direction of the
   * error would be the dangerous one.
   *
   * `bridgeCapacity` below already takes `gas: number | null` for exactly this
   * reason. This is the same rule on the other chain.
   */
  fee: number | null;
  /** True when the source side is the funding account, which must stay alive. */
  spendingFromFunding: boolean;
  /**
   * The chain's existential deposit in whole native tokens, from its runtime
   * constant, or NULL before the chain has answered. Null is not zero, for the
   * fee's reason: the native maximum from funding is then not offered.
   */
  existential: number | null;
  /** The native token's symbol (VENUE_NATIVE_SYMBOL), for the messages. */
  symbol: string;
};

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

export const transferCapacity = ({
  isNative,
  sourceBalance,
  nativeBalance,
  fee,
  spendingFromFunding,
  existential,
  symbol,
}: CapacityInput): Capacity => {
  /*
    NO QUOTE. Handled before anything else, because every branch below either
    compares against the fee or subtracts it, and both are meaningless here.

    What is still knowable without it:

    - A NON-NATIVE asset is unaffected. Its balance and the native token that
      pays the fee are different balances, so the whole asset balance is
      movable exactly as it would be with a quote. If the funding account
      cannot cover the fee, the chain refuses with its own accurate message -
      the same position `bridgeCapacity` takes when gas comes from elsewhere.

    - The EXISTENTIAL DEPOSIT is a chain constant, not a quote. So for native
      spending from funding we can still say, with certainty, that an account
      at or below it has nothing spare - the ED alone settles it, and that
      message is the one 5.11 says to give.

    - What is NOT knowable is the MAXIMUM, whenever the fee and the amount come
      out of the same balance. `max: null` says so, and the caller disables Max
      rather than filling in a figure we know is wrong.
  */
  if (fee === null) {
    if (sourceBalance === null) return { movable: true, max: null };

    if (!isNative) {
      return sourceBalance > 0
        ? { movable: true, max: round(sourceBalance) }
        : { movable: false, reason: "You have none of this asset to move." };
    }

    if (spendingFromFunding && existential !== null && sourceBalance <= existential) {
      return {
        movable: false,
        reason:
          `Your funding account must keep ${existential} ${symbol} to stay open. ` +
          `You have ${sourceBalance}, so there is nothing spare to move.`,
      };
    }

    return sourceBalance > 0
      ? { movable: true, max: null }
      : { movable: false, reason: "You have none of this asset to move." };
  }

  // A fee has to be payable in the native token whatever is being moved,
  // because there is no conversion pool. Checked first, and separately from the
  // amount, so the message can name the native token rather than this asset.
  if (nativeBalance !== null && nativeBalance < fee) {
    return {
      movable: false,
      reason: `You need about ${fee} ${symbol} in your funding account for the network fee. You have ${nativeBalance}.`,
    };
  }

  if (sourceBalance === null) {
    // Unknown is not zero. Blocking here would strand a user whose funds are
    // fine because one read failed.
    return { movable: true, max: null };
  }

  // Moving a non-native asset does not touch the native balance that keeps the
  // account alive, so the whole balance is movable.
  if (!isNative) {
    return sourceBalance > 0
      ? { movable: true, max: round(sourceBalance) }
      : { movable: false, reason: "You have none of this asset to move." };
  }

  // Native: spending from the account that must stay above ED keeps the ED.
  // Without the chain's figure there is no safe maximum, as without a fee.
  const keep = spendingFromFunding ? existential : 0;
  if (keep === null) {
    return sourceBalance > 0
      ? { movable: true, max: null }
      : { movable: false, reason: "You have none of this asset to move." };
  }
  const reserved = keep + fee;
  const max = round(sourceBalance - reserved);

  if (max <= 0) {
    const shortfall = round(reserved - sourceBalance + 0.00000001);

    if (spendingFromFunding) {
      /*
        The exact case 5.11 is about. Name the ED, not the fee - the fee is
        usually the smaller number and saying it alone is a lie the user cannot
        act on. Give the figure that would work.
      */
      return {
        movable: false,
        reason:
          `Your funding account must keep ${keep} ${symbol} to stay open, ` +
          `plus about ${fee} for the fee. You have ${sourceBalance}, so there is nothing spare to move. ` +
          `Add about ${shortfall > 0 ? shortfall : 0.01} ${symbol} to move any.`,
      };
    }

    return {
      movable: false,
      reason: `You have ${sourceBalance} ${symbol}, and about ${fee} is needed for the network fee.`,
    };
  }

  return { movable: true, max };
};

/**
 * The "move everything" figure.
 *
 * Exists so a Max button and the validation cannot disagree - if the button
 * filled in the raw balance, pressing it would produce an amount the form then
 * rejects, which reads as the app arguing with itself.
 */
export const maxMovable = (input: CapacityInput): number | null => {
  const c = transferCapacity(input);
  return c.movable ? c.max : null;
};


/**
 * How much of a bridged asset can actually be sent.
 *
 * WHY THIS SITS BESIDE `transferCapacity` RATHER THAN REUSING IT
 * They answer the same question - how much can leave - on two chains with
 * different rules. Polkadex reserves an existential deposit; an EVM chain does
 * not, but its gas comes out of the NATIVE balance, which is the same balance
 * being bridged when the asset is native. Keeping both here makes the difference
 * legible instead of tempting someone to pass a flag into one function.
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
  assetIsGasCurrency,
  assetBalance,
  gasBalance,
  gas,
}: {
  /** True when bridging the chain's native token, e.g. ETH on Ethereum. */
  assetIsGasCurrency: boolean;
  assetBalance: number | null;
  /** Native balance that pays gas. Same number as assetBalance when native. */
  gasBalance: number | null;
  /** Estimated gas, in the native token. Null when we cannot quote it. */
  gas: number | null;
}): Capacity => {
  if (assetBalance === null) return { movable: true, max: null };

  if (gas === null) {
    /*
      No gas quote. What is safe to do depends entirely on whether gas comes out
      of THIS balance, and my first version got that wrong in the dangerous
      direction.

      NOT the gas currency: gas leaves a different balance, so the whole of this
      one can go. The wallet will refuse an underfunded transaction with its own
      accurate message.

      IS the gas currency: filling the whole balance is KNOWN to fail - there
      would be nothing left to pay with. We cannot compute the right maximum, so
      the honest answer is to say so rather than offer a figure we know is wrong.
      This app already takes that position elsewhere: `gasReadiness` in
      feeBreakdown.ts reports source gas as unquotable rather than as zero.
    */
    if (assetIsGasCurrency) {
      return assetBalance > 0
        ? {
            movable: true,
            // Movable, but no maximum can be offered. The caller disables Max
            // rather than filling it with the balance.
            max: null,
          }
        : { movable: false, reason: "You have none of this asset to bridge." };
    }

    return assetBalance > 0
      ? { movable: true, max: round(assetBalance) }
      : { movable: false, reason: "You have none of this asset to bridge." };
  }

  if (!assetIsGasCurrency) {
    if (gasBalance !== null && gasBalance < gas) {
      return {
        movable: false,
        reason: `You need about ${gas} for gas on the source chain, and you have ${gasBalance}.`,
      };
    }
    // Gas comes from a different balance, so all of this asset can go.
    return assetBalance > 0
      ? { movable: true, max: round(assetBalance) }
      : { movable: false, reason: "You have none of this asset to bridge." };
  }

  // Native: the amount and the gas come out of the same balance.
  const max = round(assetBalance - gas);
  if (max <= 0) {
    return {
      movable: false,
      reason: `Gas costs about ${gas} and comes out of this same balance. You have ${assetBalance}, so there is nothing left to bridge.`,
    };
  }
  return { movable: true, max };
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
