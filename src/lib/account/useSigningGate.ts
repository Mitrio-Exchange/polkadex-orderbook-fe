import { useCallback, useRef, useState } from "react";
import { useUserAccounts } from "@aksumite/react-providers";

import { useProfile } from "@orderbook/core/providers/user/profile";

import { gateDecision, signingRoute } from "./signingGate";
import { pairOrUndefined } from "@orderbook/core/helpers/keyringPair";

/**
 * Run a write, unlocking the trading account first if it needs one, and then
 * CONTINUING the write the user asked for.
 *
 * WHY RESUMPTION IS THE POINT
 * The obvious version of this stops the action, shows a password box, and
 * leaves the user to click Cancel again afterwards. That is barely better than
 * the bare "Please unlock your account first" it replaces, and it is dangerous
 * in one specific way: someone who unlocks and sees the modal close has every
 * reason to think the cancel went through. If it did not, they find out when
 * the order fills - the exact failure cancel was built to prevent.
 *
 * So the action is held in a ref and invoked on a successful unlock. Held in a
 * REF rather than state because it is a closure over the caller's arguments; in
 * state it would be captured by a stale render and could re-run against the
 * wrong order.
 *
 * DISMISSING THE MODAL DISCARDS THE ACTION. Closing a password prompt means
 * "no", and a held write that fires later, unprompted, would be the worst
 * possible reading of that.
 */
export function useSigningGate() {
  const { wallet } = useUserAccounts();
  const {
    selectedAddresses: { mainAddress, tradeAddress },
  } = useProfile();

  const [unlockFor, setUnlockFor] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const pending = useRef<(() => Promise<void>) | null>(null);

  const route = signingRoute({ mainAddress, tradeAddress });
  const address = route === "local" ? tradeAddress : mainAddress;

  // `undefined` when the keyring has no pair for this address, which
  // gateDecision treats as blocking rather than as "unlocked".
  const pair = route === "local" ? pairOrUndefined(wallet, address) : undefined;
  const isLocked = route === "local" ? pair?.isLocked : undefined;

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBlocked(null);

      const decision = gateDecision({ route, address, isLocked });

      if (decision.action === "blocked") {
        setBlocked(decision.message);
        return;
      }

      if (decision.action === "unlock") {
        pending.current = action;
        setUnlockFor(decision.address);
        return;
      }

      await action();
    },
    [route, address, isLocked]
  );

  const onUnlocked = useCallback(async () => {
    const action = pending.current;
    // Cleared BEFORE awaiting. If the action throws, a stale closure left in
    // the ref would fire again on the next unlock, against arguments the user
    // has moved on from.
    pending.current = null;
    setUnlockFor(null);
    if (action) await action();
  }, []);

  const onDismiss = useCallback(() => {
    pending.current = null;
    setUnlockFor(null);
  }, []);

  return {
    /** Wrap the write. Handles unlock and resumption. */
    run,
    /** The keyring pair to unlock, or undefined. Passed to UnlockModal. */
    pair,
    /** Non-null while the prompt should be open. */
    unlockFor,
    onUnlocked,
    onDismiss,
    /** Set when the write cannot proceed and the user cannot fix it here. */
    blocked,
  };
}
