import { useEffect, useId, useRef, useState } from "react";
import { useUserAccounts } from "@aksumite/react-providers";
import { pairOrUndefined } from "@orderbook/core/helpers/keyringPair";
import { BRAND } from "@/config/brand";
import { KEY_LOCK as T } from "@/copy/keyLock";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import { backupPasswordIssue } from "@/lib/account/downloadBackup";
import { lockKind, setKeyLock, type LockWallet } from "@/lib/account/keyLock";
import { attemptUnlock } from "@/lib/account/lockState";
import { createPasskey, forgetPasskey, openPasskey, passkeyLockOf, passkeySupported, PasskeyError, type PasskeyLock } from "@/lib/account/passkey";
import { trunc } from "@/lib/format";
import { Button, Field, Input } from "@/ui";
import { UnlockModal } from "./UnlockModal";

/**
 * Lock, change the lock of, or unlock this device's trading key (decision K1, #99; story #403).
 *
 * Making a passkey and using it are two buttons on purpose. Using it once proves it can open the
 * key before the key depends on it, and Safari lets a page ask for a passkey only from a press.
 */
export function KeyLock({ address }: { address: string }) {
  const { wallet } = useUserAccounts();
  const store = wallet as unknown as LockWallet | null | undefined;
  const pair = pairOrUndefined(wallet, address);
  const [step, setStep] = useState<"closed" | "choose" | "password">("closed");
  const [passkeys, setPasskeys] = useState<boolean | null>(null);
  const [made, setMade] = useState<PasskeyLock | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [unlocking, setUnlocking] = useState<(() => void) | null>(null);
  const helpId = useId();
  const errorId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const asked = useRef<AbortController | null>(null);
  const opened = step !== "closed";

  const unused = useRef<PasskeyLock | null>(null);
  unused.current = made;
  useEffect(() => () => {
    asked.current?.abort();
    // A passkey that locks nothing would only be one more to choose from later.
    if (unused.current) void forgetPasskey(unused.current.id);
  }, []);
  useEffect(() => {
    if (!opened) return;
    let live = true;
    void passkeySupported().then((yes) => { if (live) setPasskeys(yes); });
    heading.current?.focus();
    return () => { live = false; };
  }, [opened]);
  // The next step is this button, also after a try that did not work.
  useEffect(() => { if (made && !busy) next.current?.querySelector("button")?.focus(); }, [made, busy]);

  if (!store || !pair) return null;
  if (!opened) return <Button full size="sm" variant="secondary" className="min-h-[44px]" onClick={() => setStep("choose")}>{T.title}</Button>;

  const kind = lockKind(store, address);
  const label = T.passkeyLabel(trunc(pair.address));
  const refuse = (cause: unknown) => setError(!(cause instanceof PasskeyError) ? T.failed
    : cause.reason === "unsupported" ? T.passkeyUnsupported : T.passkeyRefused);

  /* Every change needs the key open. One without a lock opens by itself. */
  const withOpenKey = (action: () => void, whenOpened = action) => {
    setError(null);
    setDone(null);
    const current = pairOrUndefined(wallet, address);
    if (current?.isLocked && !attemptUnlock(current, "").ok) { setUnlocking(() => whenOpened); return; }
    action();
  };
  const save = (secret: string, passkey?: PasskeyLock) => {
    const old = passkeyLockOf(pairOrUndefined(wallet, address)?.meta);
    try { setKeyLock(store, address, secret, passkey); }
    catch { setError(T.failed); return; }
    unused.current = null;
    if (old) void forgetPasskey(old.id);
    setMade(null);
    setPassword("");
    setRepeated("");
    setStep("choose");
    setDone(secret ? T.locked : T.removed);
    heading.current?.focus();
  };
  const usingPasskey = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (asked.current) return;
    const request = asked.current = new AbortController();
    setError(null);
    setBusy(true);
    try { await work(request.signal); }
    catch (cause) { if (!request.signal.aborted) refuse(cause); }
    finally { asked.current = null; if (!request.signal.aborted) setBusy(false); }
  };
  const make = () => void usingPasskey(async (signal) => {
    const passkey = await createPasskey(BRAND.name, label, signal);
    if (signal.aborted) void forgetPasskey(passkey.id);
    else setMade(passkey);
  });
  const finish = (passkey: PasskeyLock) => void usingPasskey(async (signal) => {
    const secret = await openPasskey(passkey, signal);
    if (!signal.aborted) save(secret, passkey);
  });
  const lockWithPassword = () => {
    const issue = backupPasswordIssue(password, repeated);
    if (issue) { setError(issue === R.backupMismatch ? T.passwordMismatch : T.passwordWeak); return; }
    save(password);
  };
  const leave = () => {
    if (made) void forgetPasskey(made.id);
    setMade(null);
    setPassword("");
    setRepeated("");
    setError(null);
    setStep("choose");
    heading.current?.focus();
  };

  const button = "min-h-[44px]";
  return <section aria-label={T.title} className="w-full text-left flex flex-col gap-2 border-t border-border pt-3">
    <h3 ref={heading} tabIndex={-1} className="font-semibold text-sm">{T.title}</h3>
    <p className="text-sm">{T[kind]}</p>
    <p className="text-xs text-muted">{T.what} {T.limit}</p>
    <p className="text-xs text-muted">{T.lost}</p>
    {error && <p id={errorId} role="alert" className="text-xs text-failure">{error}</p>}
    {done && <p role="status" className="text-xs">{done}</p>}
    {busy && <p role="status" className="text-xs">{T.creating}</p>}

    {made ? <>
      <p role="status" className="text-xs">{T.created}</p>
      <div ref={next}><Button full size="sm" className={button} disabled={busy} onClick={() => finish(made)}>{T.finish}</Button></div>
      <Button full size="sm" variant="ghost" className={button} disabled={busy} onClick={leave}>{T.back}</Button>
    </> : step === "password" ? <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); lockWithPassword(); }}>
      {/* A password service files the password under this name. */}
      <input className="hidden" type="text" name="username" autoComplete="username" readOnly value={label} />
      <Field label={T.newPassword}>
        <Input className={button} type="password" name="new-password" autoComplete="new-password" autoFocus aria-describedby={error ? errorId : helpId}
          value={password} onChange={(event) => { setPassword(event.target.value); setError(null); }} />
      </Field>
      <p id={helpId} className="text-xs text-muted">{T.passwordHelp}</p>
      <Field label={T.repeat}>
        <Input className={button} type="password" name="repeat-password" autoComplete="new-password"
          value={repeated} onChange={(event) => { setRepeated(event.target.value); setError(null); }} />
      </Field>
      <Button full size="sm" className={button} type="submit">{T.savePassword}</Button>
      <Button full size="sm" variant="ghost" className={button} type="button" onClick={leave}>{T.back}</Button>
    </form> : <>
      {passkeys && <>
        <Button full size="sm" className={button} disabled={busy} onClick={() => withOpenKey(make, () => { setDone(T.nowOpen); heading.current?.focus(); })}>{T.usePasskey}</Button>
        <p className="text-xs text-muted">{T.passkeyHelp}</p>
      </>}
      {passkeys === false && <p className="text-xs text-muted">{T.noPasskeys}</p>}
      <Button full size="sm" variant="secondary" className={button} disabled={busy} onClick={() => withOpenKey(() => setStep("password"))}>{T.usePassword}</Button>
      {kind !== "none" && <Button full size="sm" variant="ghost" className={button} disabled={busy} onClick={() => withOpenKey(() => save(""))}>{T.remove}</Button>}
    </>}
    <UnlockModal open={unlocking !== null} account={pair} purpose={T.openFirst} onClose={() => setUnlocking(null)}
      onUnlocked={() => { const then = unlocking; setUnlocking(null); then?.(); }} />
  </section>;
}
