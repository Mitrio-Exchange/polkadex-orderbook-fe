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
 * VERIFIED CHAIN FACTS (read from polkadex-node, 2026-08-15)
 *   - `ExistentialDeposit: Balance = PDEX`, so 1 PDEX. An account holding a
 *     native balance below it is reaped.
 *   - There is no USDT/PDEX conversion pool, so fees are payable in PDEX only.
 *
 * ONE ASSUMPTION, FLAGGED RATHER THAN HIDDEN
 * Both transfer directions are assumed to draw their fee from the funding
 * account's PDEX, since the trading key signs as a proxy for it. If that is
 * wrong for the trading -> funding leg, this module is the only place to change.
 *
 * Import-free.
 */

/** 1 PDEX, from `ExistentialDeposit` in the mainnet runtime. */
export const EXISTENTIAL_PDEX = 1;

export type CapacityInput = {
  /** The asset being moved. */
  isNative: boolean;
  /** Balance of that asset on the side being spent. Null when unknown. */
  sourceBalance: number | null;
  /** PDEX held by the funding account, which is what pays fees. */
  nativeBalance: number | null;
  /** Best estimate of the network fee, in PDEX. */
  fee: number;
  /** True when the source side is the funding account, which must stay alive. */
  spendingFromFunding: boolean;
};

export type Capacity =
  /** Nothing can be moved, and this is the constraint that bound. */
  | { movable: false; reason: string }
  /** `max` is null when a balance was unknown - do not block on a failed read. */
  | { movable: true; max: number | null };

const round = (n: number): number =>
  // Trim floating-point noise so a max of 8.999999999999998 does not become an
  // amount the chain rejects for exceeding the balance.
  Math.floor(n * 1e8) / 1e8;

export const transferCapacity = ({
  isNative,
  sourceBalance,
  nativeBalance,
  fee,
  spendingFromFunding,
}: CapacityInput): Capacity => {
  // A fee has to be payable in PDEX whatever is being moved, because there is
  // no conversion pool. Checked first, and separately from the amount, so the
  // message can say "you need PDEX" rather than something about this asset.
  if (nativeBalance !== null && nativeBalance < fee) {
    return {
      movable: false,
      reason: `You need about ${fee} PDEX in your funding account for the network fee. You have ${nativeBalance}.`,
    };
  }

  if (sourceBalance === null) {
    // Unknown is not zero. Blocking here would strand a user whose funds are
    // fine because one read failed.
    return { movable: true, max: null };
  }

  // Moving a non-native asset does not touch the PDEX balance that keeps the
  // account alive, so the whole balance is movable.
  if (!isNative) {
    return sourceBalance > 0
      ? { movable: true, max: round(sourceBalance) }
      : { movable: false, reason: "You have none of this asset to move." };
  }

  // Native, and spending from the account that must stay above ED.
  const reserved = spendingFromFunding ? EXISTENTIAL_PDEX + fee : fee;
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
          `Your funding account must keep ${EXISTENTIAL_PDEX} PDEX to stay open, ` +
          `plus about ${fee} for the fee. You have ${sourceBalance}, so there is nothing spare to move. ` +
          `Add about ${shortfall > 0 ? shortfall : 0.01} PDEX to move any.`,
      };
    }

    return {
      movable: false,
      reason: `You have ${sourceBalance} PDEX, and about ${fee} is needed for the network fee.`,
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
