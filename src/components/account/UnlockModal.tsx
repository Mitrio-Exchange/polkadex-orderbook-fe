import { useEffect, useState } from "react";

import { Modal, Button, Input, Field } from "@/ui";
import { attemptUnlock } from "@/lib/account/lockState";

/**
 * The password prompt for a locked trading account.
 *
 * WHY IT EXISTS: four hooks in the data layer throw "Please unlock your account
 * first" and, until now, nothing in MM could unlock anything. That message named
 * a door that did not exist - the only way out was to disconnect and reconnect.
 *
 * TWO THINGS IT DOES THAT A PLAIN PROMPT WOULD NOT
 *
 * 1. It tries an EMPTY password first, silently, on open. Accounts saved without
 *    a password unlock with "", and asking those people for a password they
 *    never set is its own dead end. The box only appears if that fails.
 * 2. It says what the unlock is FOR. "Enter your password" with no context, in
 *    the middle of cancelling an order, reads like a phishing prompt - and a
 *    self-custodial exchange is exactly where a user should be suspicious of an
 *    unexplained password box.
 */
export function UnlockModal({
  open,
  account,
  purpose,
  onClose,
  onUnlocked,
}: {
  open: boolean;
  account:
    | { isLocked?: boolean; unlock: (password: string) => void }
    | null
    | undefined;
  /** What the user was doing, e.g. "cancel this order". */
  purpose: string;
  onClose: () => void;
  onUnlocked: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Try the no-password case before showing anything. Runs on open rather than
  // on mount so a second attempt in the same session re-tries it.
  useEffect(() => {
    if (!open || !account) return;
    const result = attemptUnlock(account, "");
    if (result.ok) {
      onUnlocked();
      onClose();
    }
    // Deliberately not depending on onUnlocked/onClose identity: callers pass
    // inline closures, and re-running this on every render would retry the
    // unlock in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, account]);

  useEffect(() => {
    if (!open) {
      // Never leave a typed password in memory behind a closed modal.
      setPassword("");
      setError(null);
    }
  }, [open]);

  const submit = () => {
    const result = attemptUnlock(account, password);
    if (result.ok) {
      setPassword("");
      onUnlocked();
      onClose();
      return;
    }
    setError(result.message);
  };

  return (
    <Modal open={open} onClose={onClose} title="Unlock your trading account">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3"
      >
        <p className="text-sm text-muted max-w-prose">
          {/* Names the action. An unexplained password box mid-flow reads as
              phishing, and on a self-custodial exchange that suspicion is
              correct behaviour rather than paranoia. */}
          Your trading key is encrypted on this device. Enter its password to{" "}
          {purpose}.
        </p>

        <Field label="Password">
          <Input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Trading account password"
          />
        </Field>

        {error && (
          <p role="alert" className="text-xs text-down">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          {/*
            "Not now", never "Cancel".

            This modal is opened with a `purpose` and the purpose is sometimes
            the word cancel: "Enter its password to cancel this order." A
            dismiss button reading "Cancel" then sits directly under a sentence
            about cancelling, and a user could reasonably read it as confirming
            the cancellation rather than abandoning it. Dismissing here means
            the opposite - the held write is discarded.

            Any label for this button has to be wrong-proof against every
            purpose string a caller might pass, so it must not be a verb at all.
          */}
          <Button type="button" variant="ghost" onClick={onClose}>
            Not now
          </Button>
          <Button type="submit">Unlock</Button>
        </div>
      </form>
    </Modal>
  );
}
