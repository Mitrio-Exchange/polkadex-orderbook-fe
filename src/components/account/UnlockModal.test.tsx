import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { UnlockModal } from "./UnlockModal";
import { UNLOCK as T } from "@/copy/unlock";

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
    expect(screen.getByPlaceholderText(T.placeholder)).toBeInTheDocument();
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
    expect(screen.getByText(T.prompt("cancel this order"))).toBeInTheDocument();
  });

  it("says only what is true about the key (review 2026-11-18, 3.2 S2)", () => {
    // The default key is stored with an empty password, so "encrypted" was a
    // promise this state does not keep. It says where the key is and what D7's
    // limits allow; the positive half proves the probe reads the dialog.
    const unlock = vi.fn(() => {
      throw new Error("wrong");
    });
    render(
      <UnlockModal open account={lockedAccount(unlock)} purpose="cancel this order" onClose={vi.fn()} onUnlocked={vi.fn()} />
    );
    const dialog = document.body.textContent ?? "";
    expect(dialog).toContain(T.stored);
    expect(dialog).toContain(T.limits);
    expect(dialog.toLowerCase()).not.toContain("encrypt");
    expect(dialog.toLowerCase()).not.toContain("trading account");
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

    await userEvent.type(screen.getByPlaceholderText(T.placeholder), "hunter2");
    await userEvent.click(screen.getByRole("button", { name: T.unlock }));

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

    await userEvent.type(screen.getByPlaceholderText(T.placeholder), "nope");
    await userEvent.click(screen.getByRole("button", { name: T.unlock }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(T.wrongPassword);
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

    await userEvent.type(screen.getByPlaceholderText(T.placeholder), "nope");
    await userEvent.click(screen.getByRole("button", { name: T.unlock }));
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

    await userEvent.type(screen.getByPlaceholderText(T.placeholder), "secret");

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

    expect(screen.getByPlaceholderText(T.placeholder)).toHaveValue("");
  });
});

describe("the dismiss button's label", () => {
  const account = { isLocked: true, unlock: vi.fn(() => { throw new Error("no"); }) };

  it("is not a verb that could be read as confirming the purpose", () => {
    /*
      The modal is opened with a `purpose` and injects it into its own sentence:
      "Enter its password to cancel this order." The dismiss button used to read
      "Cancel", directly beneath that - which a user could reasonably take as
      confirming the cancellation rather than abandoning it.

      Dismissing means the opposite: the held write is discarded and nothing
      happens. So this button's label has to be wrong-proof against every
      purpose string a caller might pass.
    */
    render(
      <UnlockModal
        open
        account={account}
        purpose="cancel this order"
        onClose={vi.fn()}
        onUnlocked={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /not now/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^cancel$/i })).toBeNull();
  });

  it("still dismisses", () => {
    // Proving the probe: the label changed, the behaviour must not have.
    const onClose = vi.fn();
    render(
      <UnlockModal
        open
        account={account}
        purpose="withdraw"
        onClose={onClose}
        onUnlocked={vi.fn()}
      />
    );

    screen.getByRole("button", { name: /not now/i }).click();
    expect(onClose).toHaveBeenCalled();
  });
});

describe("password correction", () => {
  const locked = () => lockedAccount(() => { throw new Error("locked"); });
  const props = { open: true, purpose: "cancel this order", onClose: vi.fn(), onUnlocked: vi.fn() };

  it("describes the pending action when the password receives focus", () => {
    render(<UnlockModal {...props} account={locked()} />);
    const field = screen.getByLabelText(T.password);
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(expect.stringContaining(T.prompt(props.purpose)));
  });

  it("links a failed attempt to the field and removes the warning while editing", async () => {
    render(<UnlockModal {...props} account={locked()} />);
    const field = screen.getByLabelText(T.password);
    await userEvent.type(field, "wrong");
    await userEvent.click(screen.getByRole("button", { name: T.unlock }));
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(expect.stringContaining(T.wrongPassword));
    expect(field).toHaveAccessibleDescription(expect.stringContaining(T.prompt(props.purpose)));
    await userEvent.type(field, "x");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field).not.toHaveAttribute("aria-invalid", "true");
    expect(field).not.toHaveAccessibleDescription(expect.stringContaining(T.wrongPassword));
    expect(props.onUnlocked).not.toHaveBeenCalled();
  });

  it("drops the password and error when the selected key changes in an open dialog", async () => {
    const view = render(<UnlockModal {...props} account={locked()} />);
    await userEvent.type(screen.getByLabelText(T.password), "wrong{Enter}");
    expect(screen.getByRole("alert")).toBeVisible();
    view.rerender(<UnlockModal {...props} account={locked()} />);
    expect(screen.getByLabelText(T.password)).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

it("resumes a passwordless action once per opening even under StrictMode", () => {
  const account = lockedAccount(vi.fn());
  const onUnlocked = vi.fn();
  const dialog = (open: boolean) => <StrictMode>
    <UnlockModal open={open} account={account} purpose="cancel this order" onClose={vi.fn()} onUnlocked={onUnlocked} />
  </StrictMode>;
  const view = render(dialog(true));
  expect(onUnlocked).toHaveBeenCalledTimes(1);
  view.rerender(dialog(false));
  view.rerender(dialog(true));
  expect(onUnlocked).toHaveBeenCalledTimes(2);
});

it("discards a typed password when the request changes but the key stays the same", async () => {
  const account = lockedAccount(() => { throw Error("locked"); });
  const dialog = (purpose: string) => <UnlockModal open account={account} purpose={purpose}
    onClose={vi.fn()} onUnlocked={vi.fn()} />;
  const view = render(dialog("cancel this order"));
  await userEvent.type(screen.getByLabelText(T.password), "typed");
  view.rerender(dialog("cancel this order"));
  expect(screen.getByLabelText(T.password)).toHaveValue("typed");
  view.rerender(dialog("check your funds"));
  expect(screen.getByLabelText(T.password)).toHaveValue("");
});
