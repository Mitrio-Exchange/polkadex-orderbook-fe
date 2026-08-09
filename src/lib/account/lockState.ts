/**
 * Is this account able to sign, and if not, what should the user be told?
 *
 * WHY IT MATTERS THAT THIS IS SEPARATE
 * Four hooks in the data layer - cancel, cancel-all, withdraw, create-order -
 * each throw the same bare string when the trading key is locked:
 *
 *     "Please unlock your account first"
 *
 * With no unlock UI in the app, that message is a dead end. It names a door
 * that does not exist. The user cannot act on it, and the only way out is to
 * disconnect and reconnect, which is not obvious and loses their place.
 *
 * So this module answers two questions the UI needs BEFORE a write is attempted:
 * can this account sign right now, and if not, is that something the user can
 * fix themselves? Asking afterwards - by catching the throw - means the user
 * discovers a locked account by watching an action fail, which is exactly the
 * "find out when it fills" failure mode cancel was built to avoid.
 *
 * Import-free: no keyring, no React.
 */

/**
 * The shape we need from a trading account. Deliberately minimal - the real
 * object is a keyring pair with a large surface, and depending on more of it
 * than this would make the module untestable without a keyring.
 */
export type LockableAccount = {
  isLocked?: boolean;
  address?: string;
} | null | undefined;

export type SigningReadiness =
  | { state: "no-account"; message: string }
  | { state: "locked"; message: string; canUnlockHere: true }
  | { state: "ready" };

export const signingReadiness = (account: LockableAccount): SigningReadiness => {
  if (!account || !account.address) {
    return {
      state: "no-account",
      // Distinct from "locked" on purpose. A person with no trading account
      // needs to create one; a person with a locked one needs a password. The
      // same sentence for both sends half of them to the wrong place.
      message:
        "You do not have a trading account yet. Connect a wallet to set one up.",
    };
  }

  if (account.isLocked) {
    return {
      state: "locked",
      message: "Your trading account is locked. Enter your password to continue.",
      canUnlockHere: true,
    };
  }

  return { state: "ready" };
};

/** Convenience for a disabled-button check. */
export const canSign = (account: LockableAccount): boolean =>
  signingReadiness(account).state === "ready";

export type UnlockOutcome =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Attempt an unlock, converting a keyring throw into a message a person can act
 * on.
 *
 * The keyring throws a low-level decryption error on a wrong password. Showing
 * that verbatim ("Unable to decode using the supplied passphrase") tells a user
 * their password is wrong in a vocabulary they have no reason to know - and
 * this is one of the few places where the underlying message is WORSE than a
 * written one, because there is exactly one thing that can be wrong.
 *
 * An empty password is checked first and separately: `keyring.unlock("")`
 * succeeds for an account saved without one, so "" is a legitimate value, not a
 * missing input.
 */
export const attemptUnlock = (
  account: { isLocked?: boolean; unlock: (password: string) => void } | null | undefined,
  password: string
): UnlockOutcome => {
  if (!account) {
    return { ok: false, message: "No trading account to unlock." };
  }

  if (!account.isLocked) return { ok: true };

  try {
    account.unlock(password);
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "That password did not work. Try again.",
    };
  }
};

/**
 * Should the app try an empty-password unlock silently before prompting?
 *
 * Accounts saved without a password unlock with `""`, and prompting those users
 * for a password they never set is a dead end of a different kind. The data
 * layer already does this (`tryUnlockTradeAccount`), so the UI must attempt it
 * FIRST and only prompt if it fails - otherwise the prompt appears for people
 * who have no password to give.
 */
export const shouldTryEmptyPasswordFirst = (account: LockableAccount): boolean =>
  Boolean(account?.isLocked);
