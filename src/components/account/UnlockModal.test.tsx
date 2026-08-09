import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { UnlockModal } from "./UnlockModal";

/*
 * Ground truth: MM had no unlock UI at all. Four data-layer hooks throw
 * "Please unlock your account first" and, until this, the only escape was to
 * disconnect and reconnect - a message naming a door that did not exist.
 */

const lockedAccount = (onUnlock: (p: string) => void) => ({
  isLocked: true,
  unlock: onUnlock,
});

describe("UnlockModal", () => {
  it("TRIES AN EMPTY PASSWORD FIRST and never shows the box if it works", async () => {
    // Accounts saved without a password unlock with "". Asking those people for
    // a password they never set is its own dead end.
    const unlock = vi.fn();
    const onUnlocked = vi.fn();
    const onClose = vi.fn();

    render(
      <UnlockModal
        open
        account={{ isLocked: true, unlock }}
        purpose="cancel this order"
        onClose={onClose}
        onUnlocked={onUnlocked}
      />
    );

    expect(unlock).toHaveBeenCalledWith("");
    expect(onUnlocked).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the password box when the empty attempt fails", () => {
    const unlock = vi.fn((p: string) => {
      if (p === "") throw new Error("wrong");
    });
    render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );
    expect(screen.getByPlaceholderText("Trading account password")).toBeInTheDocument();
  });

  it("SAYS WHAT THE UNLOCK IS FOR", () => {
    // An unexplained password box in the middle of cancelling an order reads as
    // phishing - and on a self-custodial exchange that suspicion is correct
    // behaviour, not paranoia.
    const unlock = vi.fn(() => {
      throw new Error("wrong");
    });
    render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );
    expect(screen.getByText(/cancel this order/)).toBeInTheDocument();
    expect(screen.getByText(/encrypted on this device/)).toBeInTheDocument();
  });

  it("unlocks with a typed password and closes", async () => {
    const attempts: string[] = [];
    const unlock = vi.fn((p: string) => {
      attempts.push(p);
      if (p !== "hunter2") throw new Error("wrong");
    });
    const onUnlocked = vi.fn();
    const onClose = vi.fn();

    render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="withdraw"
        onClose={onClose}
        onUnlocked={onUnlocked}
      />
    );

    await userEvent.type(screen.getByPlaceholderText("Trading account password"), "hunter2");
    await userEvent.click(screen.getByRole("button", { name: "Unlock" }));

    expect(attempts).toEqual(["", "hunter2"]);
    expect(onUnlocked).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("reports a wrong password in words a person can act on", async () => {
    const unlock = vi.fn(() => {
      // What the keyring actually throws.
      throw new Error("Unable to decode using the supplied passphrase");
    });
    render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );

    await userEvent.type(screen.getByPlaceholderText("Trading account password"), "nope");
    await userEvent.click(screen.getByRole("button", { name: "Unlock" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("That password did not work");
    // The keyring's own wording is accurate and useless here.
    expect(alert).not.toHaveTextContent(/passphrase/i);
  });

  it("does not call onUnlocked when the password is wrong", async () => {
    const onUnlocked = vi.fn();
    const unlock = vi.fn(() => {
      throw new Error("wrong");
    });
    render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={onUnlocked}
      />
    );

    await userEvent.type(screen.getByPlaceholderText("Trading account password"), "nope");
    await userEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  it("does not keep a typed password behind a closed modal", async () => {
    const unlock = vi.fn(() => {
      throw new Error("wrong");
    });
    const { rerender } = render(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );

    await userEvent.type(screen.getByPlaceholderText("Trading account password"), "secret");

    rerender(
      <UnlockModal
        open={false}
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );
    rerender(
      <UnlockModal
        open
        account={lockedAccount(unlock)}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText("Trading account password")).toHaveValue("");
  });
});
