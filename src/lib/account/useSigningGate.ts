import { useCallback, useEffect, useRef, useState } from "react";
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

  const [, refresh] = useState(0);
  const [blockedContext, setBlockedContext] = useState<string | null>(null);
  type Held = { action: () => Promise<void>; context: string; pair: ReturnType<typeof pairOrUndefined>; address: string };
  const pending = useRef<Held | null>(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; pending.current = null; }; }, []);

  const route = signingRoute({ mainAddress, tradeAddress });
  const address = route === "local" ? tradeAddress : mainAddress;

  // `undefined` when the keyring has no pair for this address, which
  // gateDecision treats as blocking rather than as "unlocked".
  const pair = route === "local" ? pairOrUndefined(wallet, address) : undefined;
  const isLocked = route === "local" ? pair?.isLocked : undefined;
  const context = JSON.stringify([mainAddress, tradeAddress]);
  const decision = gateDecision({ route, address, isLocked });
  // A refusal belongs to the attempt that raised it. Restoring the key or
  // switching wallets retires that notice without replaying the action.
  if (blockedContext !== null && (blockedContext !== context || decision.action !== "blocked")) {
    setBlockedContext(null);
  }
  const latest = useRef({ context, pair, route, address });
  latest.current = { context, pair, route, address };
  // An approval is tied to this exact key and wallet. Clear it on the first
  // render of a replacement, including a removed/restored key at the same address.
  if (pending.current && (pending.current.context !== context || pending.current.pair !== pair)) pending.current = null;

  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (!mounted.current || pending.current) return;
      setBlockedContext(null);
      const current = latest.current;
      const decision = gateDecision({ route: current.route, address: current.address, isLocked: current.pair?.isLocked });

      if (decision.action === "blocked") {
        setBlockedContext(current.context);
        return;
      }

      if (decision.action === "unlock") {
        pending.current = { action, context: current.context, pair: current.pair, address: decision.address };
        refresh(n => n + 1);
        return;
      }

      await action();
    },
    []
  );

  const held = pending.current;
  const onUnlocked = useCallback(async () => {
    // A late callback from an older prompt must never consume a newer action.
    if (!mounted.current || !held || pending.current !== held) return;
    // Cleared BEFORE awaiting. If the action throws, a stale closure left in
    // the ref would fire again on the next unlock, against arguments the user
    // has moved on from.
    pending.current = null;
    refresh(n => n + 1);
    const current = latest.current;
    if (mounted.current && held && held.context === current.context && held.pair === current.pair &&
      current.pair && !current.pair.isLocked) await held.action();
  }, [held]);

  const onDismiss = useCallback(() => {
    if (!mounted.current || pending.current !== held) return;
    pending.current = null;
    refresh(n => n + 1);
  }, [held]);

  return {
    /** Wrap the write. Handles unlock and resumption. */
    run,
    /** The keyring pair to unlock, or undefined. Passed to UnlockModal. */
    pair,
    /** Non-null while the prompt should be open. */
    unlockFor: held?.address ?? null,
    onUnlocked,
    onDismiss,
    /** Set when the write cannot proceed and the user cannot fix it here. */
    blocked: blockedContext === context && decision.action === "blocked" ? decision.message : null,
    /** Known local blocker, available before a button is pressed. A locked key
     * is not missing: the normal unlock prompt can still resume that action. */
    issue: decision.action === "blocked" ? decision.reason : null,
  };
}
