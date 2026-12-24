import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { Modal, Button, Input, Field } from "@/ui";
import { attemptUnlock } from "@/lib/account/lockState";
import { keyOpened } from "@/lib/account/lockedOut";
import { trunc } from "@/lib/format";
import { UNLOCK as T } from "@/copy/unlock";
import { KEY_LOCK as K } from "@/copy/keyLock";
import { openPasskey, passkeyLockOf } from "@/lib/account/passkey";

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
 *
 * A key locked with a passkey (story #403) gets a button instead of the box: nobody knows its
 * password. The button waits for a press, because a passkey prompt that opens by itself looks like
 * the page asking for something the person did not start.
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
    | { isLocked?: boolean; address?: string; meta?: unknown; unlock: (password: string) => void }
    | null
    | undefined;
  /** What the user was doing, e.g. "cancel this order". */
  purpose: string;
  onClose: () => void;
  onUnlocked: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ message: string } | null>(null);

  const promptId = useId();
  const errorId = useId();
  const passkey = passkeyLockOf(account?.meta);
  const [opening, setOpening] = useState(false);
  const asked = useRef<AbortController | null>(null);
  const [request, setRequest] = useState({ open, account, purpose });
  // Clear credentials before a changed request can render with the old value.
  if (request.open !== open || request.account !== account || request.purpose !== purpose) {
    setRequest({ open, account, purpose });
    setPassword("");
    setError(null);
    setOpening(false);
  }
  // A passkey answer belongs to the prompt that asked for it. Closing or changing the prompt drops it.
  useEffect(() => () => { asked.current?.abort(); asked.current = null; }, [open, account, purpose]);

  const attempted = useRef<typeof account>(null);
  // Try the no-password case before showing anything. Runs on open rather than
  // on mount so a second attempt in the same session re-tries it.
  useEffect(() => {
    if (!open || !account) {
      attempted.current = null;
      return;
    }
    // StrictMode repeats the mount effect. Resume a held action only once.
    if (attempted.current === account) return;
    attempted.current = account;
    if (passkeyLockOf(account.meta)) return;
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

  const correction = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const group = correction.current;
    if (!error || !group) return;
    const field = group.querySelector("input");
    field?.focus({ preventScroll: true });
    // A phone keyboard can leave the focused input below the visible area.
    const height = window.visualViewport?.height ?? window.innerHeight;
    const target = group.offsetHeight <= height ? group : field;
    target?.scrollIntoView?.({ block: "center", inline: "nearest" });
  }, [error]);

  const submit = (secret = password) => {
    const result = attemptUnlock(account, secret);
    if (result.ok) {
      setPassword("");
      keyOpened();
      onUnlocked();
      onClose();
      return;
    }
    setError({ message: secret === password ? result.message : K.openFailed });
  };

  const usePasskey = async () => {
    if (!passkey || asked.current) return;
    const mine = asked.current = new AbortController();
    setError(null);
    setOpening(true);
    try {
      const secret = await openPasskey(passkey, mine.signal);
      if (!mine.signal.aborted) submit(secret);
    } catch {
      if (!mine.signal.aborted) setError({ message: K.openFailed });
    } finally {
      if (asked.current === mine) { asked.current = null; setOpening(false); }
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={T.title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!passkey) submit();
        }}
        className="flex flex-col gap-3"
      >
        {/*
          Names the action. An unexplained password box mid-flow reads as
          phishing, and on a self-custodial exchange that suspicion is correct
          behaviour rather than paranoia.

          It said "Your trading key is encrypted on this device", which is not
          true of a key stored with an empty password (review 2026-11-18, 3.2
          S2). It now says only what is true in every state: where the key is,
          and that D7's limits are what bound it.
        */}
        <p className="text-sm text-muted max-w-prose">
          {T.stored} {T.limits}
        </p>
        <p id={promptId} className="text-sm max-w-prose">{passkey ? K.prompt(purpose) : T.prompt(purpose)}</p>

        {passkey ? <div className="flex flex-col gap-2">
          {opening && <p role="status" className="text-xs">{K.opening}</p>}
          {error && <p id={errorId} role="alert" className="text-xs text-failure">{error.message}</p>}
          {error && <p className="text-xs text-muted">{K.deleted}</p>}
        </div> : <div ref={correction}>
          {account?.address && <input className="hidden" type="text" autoComplete="username" readOnly value={K.passkeyLabel(trunc(account.address))} />}
          <Field label={T.password}>
            <Input
              type="password"
              autoComplete="current-password"
              autoFocus
              aria-describedby={error ? `${promptId} ${errorId}` : promptId}
              aria-invalid={error ? true : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              placeholder={T.placeholder}
            />
          </Field>

          {error && (
            <p id={errorId} role="alert" className="text-xs text-failure">
              {error.message}
            </p>
          )}
        </div>}

        <div className="flex flex-wrap justify-end gap-2">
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
          <Button className="min-h-[44px] min-w-[44px]" type="button" variant="ghost" onClick={onClose}>
            {T.notNow}
          </Button>
          {passkey
            ? <Button className="min-h-[44px] min-w-[44px]" type="button" autoFocus aria-describedby={error ? `${promptId} ${errorId}` : promptId} disabled={opening} onClick={() => void usePasskey()}>{K.open}</Button>
            : <Button className="min-h-[44px] min-w-[44px]" type="submit">{T.unlock}</Button>}
        </div>
      </form>
    </Modal>
  );
}
