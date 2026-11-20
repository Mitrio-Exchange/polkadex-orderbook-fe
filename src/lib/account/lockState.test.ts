import { UNLOCK } from "@/copy/unlock";
import {
  attemptUnlock,
  canSign,
  shouldTryEmptyPasswordFirst,
  signingReadiness,
} from "./lockState";

/*
 * Ground truth: four hooks in the data layer throw the same bare string when
 * the trading key is locked - "Please unlock your account first" - and MM has
 * no unlock UI. That message names a door that does not exist. The only way out
 * today is to disconnect and reconnect, which is neither obvious nor lossless.
 */

describe("signingReadiness", () => {
  it("is ready for an unlocked account", () => {
    expect(signingReadiness({ address: "5Abc", isLocked: false })).toEqual({
      state: "ready",
    });
  });

  it("distinguishes NO ACCOUNT from LOCKED", () => {
    // Different problems with different remedies: one person needs to create an
    // account, the other needs a password. One sentence for both sends half of
    // them somewhere useless.
    const none = signingReadiness(null);
    const locked = signingReadiness({ address: "5Abc", isLocked: true });

    expect(none.state).toBe("no-account");
    expect(locked.state).toBe("locked");
    expect(none.message).not.toBe(locked.message);
    expect(none.message).toBe(UNLOCK.noDevice);
    expect(locked.message).toBe(UNLOCK.locked);
    // A connected user with no key sees this too, so it must not say connect.
    expect(none.message.toLowerCase()).not.toContain("connect");
    expect(none.message.toLowerCase()).toContain("set it up");
    expect(locked.message.toLowerCase()).toContain("password");
  });

  it("treats an account object with no address as no account", () => {
    // A half-populated account is not something to prompt for a password.
    expect(signingReadiness({ isLocked: true }).state).toBe("no-account");
    expect(signingReadiness({ address: "" }).state).toBe("no-account");
  });

  it("offers to unlock in place rather than sending the user away", () => {
    const locked = signingReadiness({ address: "5Abc", isLocked: true });
    expect(locked.state === "locked" && locked.canUnlockHere).toBe(true);
  });
});

describe("canSign", () => {
  it("is true only when the account is present and unlocked", () => {
    expect(canSign({ address: "5Abc", isLocked: false })).toBe(true);
    expect(canSign({ address: "5Abc", isLocked: true })).toBe(false);
    expect(canSign(null)).toBe(false);
    expect(canSign(undefined)).toBe(false);
  });
});

describe("attemptUnlock", () => {
  it("unlocks with the right password", () => {
    const unlock = vi.fn();
    expect(attemptUnlock({ isLocked: true, unlock }, "hunter2")).toEqual({ ok: true });
    expect(unlock).toHaveBeenCalledWith("hunter2");
  });

  it("treats an already-unlocked account as success without calling unlock", () => {
    // Calling unlock on an open account is harmless but pointless, and doing it
    // anyway makes a retry look like it did something.
    const unlock = vi.fn();
    expect(attemptUnlock({ isLocked: false, unlock }, "")).toEqual({ ok: true });
    expect(unlock).not.toHaveBeenCalled();
  });

  it("converts the keyring's decryption error into something a person can act on", () => {
    // "Unable to decode using the supplied passphrase" is accurate and useless.
    // There is exactly one thing that can be wrong here, so say it.
    const unlock = vi.fn(() => {
      throw new Error("Unable to decode using the supplied passphrase");
    });
    const result = attemptUnlock({ isLocked: true, unlock }, "wrong");
    expect(result).toEqual({ ok: false, message: UNLOCK.wrongPassword });
  });

  it("accepts an EMPTY password as a real attempt", () => {
    // Accounts saved without a password unlock with "". Rejecting "" as missing
    // input would lock those users out of their own account.
    const unlock = vi.fn();
    expect(attemptUnlock({ isLocked: true, unlock }, "")).toEqual({ ok: true });
    expect(unlock).toHaveBeenCalledWith("");
  });

  it("reports a missing account rather than throwing", () => {
    expect(attemptUnlock(null, "x")).toEqual({
      ok: false,
      message: UNLOCK.nothingToUnlock,
    });
  });
});

describe("shouldTryEmptyPasswordFirst", () => {
  it("is true for a locked account, so the prompt is a fallback not a greeting", () => {
    // The data layer already tries "" (tryUnlockTradeAccount). If the UI
    // prompts first, everyone who never set a password is asked for one they do
    // not have.
    expect(shouldTryEmptyPasswordFirst({ address: "5Abc", isLocked: true })).toBe(true);
  });

  it("is false when there is nothing to unlock", () => {
    expect(shouldTryEmptyPasswordFirst({ address: "5Abc", isLocked: false })).toBe(false);
    expect(shouldTryEmptyPasswordFirst(null)).toBe(false);
  });
});
