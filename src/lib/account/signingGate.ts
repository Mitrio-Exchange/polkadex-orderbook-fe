/**
 * Does this write need a local unlock before it can be attempted?
 *
 * WHY THIS IS NOT "IS THE ACCOUNT LOCKED"
 * Polkadex signs a write in one of two completely different ways, and only one
 * of them can be locked:
 *
 *   - BY EXTENSION. When there is no separate trading account - `tradeAddress`
 *     is empty, or it is the same as `mainAddress` - the browser extension
 *     signs. The extension owns its own unlock, prompts for it itself, and the
 *     app has neither the password nor any business asking for one.
 *   - BY LOCAL KEYPAIR. When a distinct trading account exists, the app holds
 *     the keyring pair and must unlock it before signing.
 *
 * `useCancelOrder` picks between these with:
 *
 *     const isSignedByExtension =
 *       tradeAddress?.trim().length === 0 || mainAddress === tradeAddress;
 *
 * so a gate that just asked "is something locked?" would show a password prompt
 * to every extension user - a password they never set, for a door that is not
 * in their way. That is the same failure as the faucet copy: an instruction the
 * person cannot act on.
 *
 * THE OTHER HALF: RESUMPTION
 * A gate that stops an action and then makes the user click again is not much
 * better than the bare "Please unlock your account first" it replaces. Worse,
 * it invites the belief that the cancel already happened. So the decision here
 * is deliberately about ONE action, held and resumed - see `useSigningGate`.
 *
 * Import-free: no keyring, no React.
 */

import { keyElsewhereMessage } from "./backup";

export type SigningRoute = "extension" | "local" | "none";

/**
 * Which signer this write will use.
 *
 * Mirrors the data layer's own test exactly. If that expression ever changes,
 * this must change with it, and the tests here are the place that will notice.
 */
export const signingRoute = ({
  mainAddress,
  tradeAddress,
}: {
  mainAddress?: string | null;
  tradeAddress?: string | null;
}): SigningRoute => {
  // No wallet at all. Not "extension" - there is nothing to sign with, and
  // calling it extension would send someone to a prompt that never appears.
  if (!mainAddress || !mainAddress.trim()) return "none";

  const trade = tradeAddress?.trim() ?? "";
  if (trade.length === 0 || trade === mainAddress) return "extension";

  return "local";
};

export type GateDecision =
  | { action: "proceed" }
  /** Show the unlock prompt, then resume the held action. */
  | { action: "unlock"; address: string }
  /** Cannot proceed and the user cannot fix it here. */
  | { action: "blocked"; message: string };

export const gateDecision = ({
  route,
  address,
  isLocked,
}: {
  route: SigningRoute;
  address?: string | null;
  /**
   * Only meaningful for the local route. Undefined means "we could not find
   * the pair", which is a different thing from "it is unlocked" - and
   * defaulting it to false would let a write proceed into a throw.
   */
  isLocked?: boolean;
}): GateDecision => {
  if (route === "none") {
    return {
      action: "blocked",
      message: "Connect a wallet to do this.",
    };
  }

  // The extension handles its own unlock. Asking here would be asking for a
  // password the app does not want and the user may not have.
  if (route === "extension") return { action: "proceed" };

  if (!address) {
    return {
      action: "blocked",
      message: "Could not find your trading account. Try reconnecting.",
    };
  }

  if (isLocked === undefined) {
    return {
      action: "blocked",
      /*
        The keyring has no pair for an address the profile says exists.

        The common cause is not corruption, it is GEOGRAPHY: the trading account
        is registered on chain - so every browser can see it and the profile
        happily selects it - while the private key sits in the local keyring of
        whichever browser generated it. Reported from real use, creating an
        account in MM and then trying to trade with it in OFE.

        "Try reconnecting" was the old wording and it was actively unhelpful:
        reconnecting cannot move a key between browsers, so it sends someone
        round a loop that can never terminate.
      */
      // Wording owned by `backup.ts`, because it names artifacts and the rule
      // about which artifacts exist belongs with the code that produces them.
      // The previous version told the user to import a recovery phrase, which
      // most people do not have - it is shown once at creation and cannot be
      // recovered from a keyring pair.
      message: keyElsewhereMessage(),
    };
  }

  if (isLocked) return { action: "unlock", address };

  return { action: "proceed" };
};
