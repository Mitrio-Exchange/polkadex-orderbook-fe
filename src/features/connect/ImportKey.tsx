import { useEffect, useId, useRef, useState } from "react";
import { getAddressFromMnemonic } from "@orderbook/core/helpers";
import { useUserAccounts } from "@aksumite/react-providers";
import { lockKind, type LockWallet } from "@/lib/account/keyLock";
import { useDeviceAccess } from "@orderbook/core/hooks/useDeviceAccess";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { importedKeyLimits, KeyWalletMismatch, KeyCheckUnavailable } from "@/lib/account/importedKey";
import { DevicePermissions } from "@/components/account/DevicePermissions";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { Button } from "@/ui";

/**
 * Adding a key from its secret words (the advanced import path), story D1.
 *
 * It used to store the key straight away, with no password and a generic name
 * (review 2026-11-18, 3.2 S6). Such a key may have older or wider limits than
 * a new one, or none. Now the words are checked first: the key's address is
 * worked out locally, its limits are read from the chain for the chosen wallet,
 * and only then can it be stored. When the limits cannot be read, the user is
 * told so and must tick that they accept it.
 *
 * The key is still stored with no password: that is decision K1's default and
 * docs/ARCHITECTURE.md section 8 says what it means.
 */
export function ImportKey({ main, onImport }: {
  main: string;
  onImport: (mnemonic: string) => Promise<void>;
}) {
  const [words, setWords] = useState("");
  const [checked, setChecked] = useState<{ mnemonic: string; address: string } | null>(null);
  const [accepted, setAccepted] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const consent = useRef<HTMLInputElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const errorId = useId();
  const warningId = useId();
  useEffect(() => { title.current?.focus(); }, []);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const access = useDeviceAccess(checked ? main : "");
  const { assets } = useOrderbookService();
  const { wallet } = useUserAccounts();
  // It is stored with no password again, so a lock put on it here would go without a word.
  const locked = !!checked && !!wallet && lockKind(wallet as unknown as LockWallet, checked.address) !== "none";

  const check = () => {
    setProblem(null);
    setChecked(null);
    setAccepted(null);
    const mnemonic = words.trim().split(/\s+/).join(" ");
    if (![12, 24].includes(mnemonic.split(" ").length)) { setProblem(S.shortPhrase); field.current?.focus(); return; }
    try { setChecked({ mnemonic, address: getAddressFromMnemonic(mnemonic) }); }
    catch { setProblem(S.badPhrase); field.current?.focus(); }
  };

  const limits = checked && importedKeyLimits({
    address: checked.address, main, snapshot: access.data, failed: access.isError,
  });
  const consentFor = limits?.state === "unknown" ? limits.why
    : limits?.state === "unlimited" ? "unlimited" : null;
  const warning = limits?.state === "unlimited" ? S.unlimited
    : limits?.state !== "unknown" ? null
    : limits.why === "no_wallet" ? S.noWallet : limits.why === "read_failed" ? S.readFailed : S.notLinked;
  const canUse = limits?.state === "known" || (consentFor !== null && accepted === consentFor);
  const invalid = !!problem && !checked;

  // A new result needs its own consent. Do not interrupt someone editing the words.
  useEffect(() => { setAccepted(null); }, [consentFor, main]);
  useEffect(() => {
    if (!limits?.state || busy) return;
    const active = document.activeElement;
    if (active !== document.body && active !== title.current?.closest('[role="dialog"]')) return;
    const target = problem ? error.current : consent.current ?? result.current;
    target?.focus();
  }, [limits?.state, consentFor, problem, busy]);

  const use = async () => {
    if (!checked || !canUse || busy) return;
    setBusy(true);
    setProblem(null);
    try { await onImport(checked.mnemonic); }
    catch (cause) {
      setProblem(cause instanceof KeyWalletMismatch ? S.wrongWallet
        : cause instanceof KeyCheckUnavailable ? S.checkUnavailable : S.addFailed);
    }
    finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-3">
    <h2 ref={title} tabIndex={-1} className="font-semibold">{S.importTitle}</h2>
    <p className="text-sm text-muted">{S.importIntro}</p>
    <label className="text-sm flex flex-col gap-1">{S.phrase}
      <textarea ref={field} aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
        value={words} rows={3} disabled={busy}
        onChange={(e) => { setWords(e.target.value); setProblem(null); setChecked(null); setAccepted(null); }}
        className="w-full bg-surface-2 border border-border rounded-xl p-3 text-sm outline-none focus:border-accent mono" />
    </label>
    {problem && <p ref={error} id={errorId} tabIndex={-1} role="alert" className="text-sm text-failure">{problem}</p>}
    {!checked && <Button full className="min-h-[44px]" onClick={check}>{S.checkKey}</Button>}
    {locked && <p role="status" className="text-sm">{S.dropsLock}</p>}
    {limits?.state === "checking" && <p ref={result} tabIndex={-1} role="status" className="text-sm">{S.checkingKey}</p>}
    {limits?.state === "known" && access.data && <>
      <p ref={result} tabIndex={-1} className="text-sm">{S.knownLimits}</p>
      <DevicePermissions scope={limits.scope} block={access.data.block} dailyWindow={access.data.dailyWindow} assets={assets ?? []} />
    </>}
    {warning && <>
      <p id={warningId} aria-live="polite" className="text-sm">{warning}</p>
      <label className="min-h-[44px] text-sm flex gap-2 items-start">
        <input ref={consent} type="checkbox" aria-describedby={warningId} disabled={busy}
          checked={accepted === consentFor} onChange={(e) => setAccepted(e.target.checked ? consentFor : null)} />
        <span>{limits?.state === "unlimited" ? S.acceptUnlimited : S.acceptUnknown}</span>
      </label>
    </>}
    {limits && limits.state !== "checking" && <Button full className="min-h-[44px]" onClick={use} disabled={!canUse || busy}>{S.useKey}</Button>}
    <p className="text-xs text-muted text-center">{C.backupFile}</p>
  </div>;
}
