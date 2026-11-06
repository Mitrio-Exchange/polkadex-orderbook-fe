/**
 * Can this write be signed now, and does it need an unlock first?
 *
 * Orders, cancels and sessions are signed by the trading key this browser holds; a withdrawal
 * request by the main account through the wallet (venue api.md §5.3), which with chain extrinsics
 * needs no gate. So an order write with no separate trading account is refused here, before
 * anything is signed, and a locked trading key is unlocked and the held action resumed (see
 * `useSigningGate`).
 *
 * Import-free: no keyring, no React.
 */

import { keyElsewhereMessage } from "./backup";
import type { LocalDeviceProblem } from "@/lib/trade/deviceProblem";

export type SigningRoute = "extension" | "local" | "none";

// What a venue write needs that a wallet extension alone cannot give it.
export const tradingKeyMessage = (): string =>
  "Choose a trading account first. Orders and cancels are signed by your trading account in this browser, not by your wallet.";

// The venue reads an account only through a session its trading key signs (venue api.md §4).
export const unlockToReadMessage = (): string => "Unlock your trading account to see its orders and balances.";

export const unlockToSignMessage = (): string => "Unlock your trading account to sign this.";

// The chain says the trading key belongs to another account than the one connected.
export const otherAccountMessage = (): string =>
  "This trading account belongs to another wallet account. Select the wallet account it was created for.";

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
  | { action: "blocked"; message: string; reason: LocalDeviceProblem };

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
      reason: "connect",
      message: "Connect a wallet to do this.",
    };
  }

  // The extension signs no venue request, so there is nothing it could sign here.
  if (route === "extension") return { action: "blocked", reason: "chooseKey", message: tradingKeyMessage() };

  if (!address) {
    return {
      action: "blocked",
      reason: "chooseKey",
      message: "Could not find your trading account. Try reconnecting.",
    };
  }

  if (isLocked === undefined) {
    return {
      action: "blocked",
      reason: "missingKey",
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
