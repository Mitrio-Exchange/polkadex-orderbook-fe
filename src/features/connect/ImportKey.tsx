import { useState } from "react";
import { getAddressFromMnemonic } from "@orderbook/core/helpers";
import { useDeviceAccess } from "@orderbook/core/hooks/useDeviceAccess";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { importedKeyLimits } from "@/lib/account/importedKey";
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
  const [accepted, setAccepted] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const access = useDeviceAccess(checked ? main : "");
  const { assets } = useOrderbookService();

  const check = () => {
    setProblem(null);
    setChecked(null);
    setAccepted(false);
    const mnemonic = words.trim().split(/\s+/).join(" ");
    if (![12, 24].includes(mnemonic.split(" ").length)) { setProblem(S.shortPhrase); return; }
    try { setChecked({ mnemonic, address: getAddressFromMnemonic(mnemonic) }); }
    catch { setProblem(S.badPhrase); }
  };

  const limits = checked && importedKeyLimits({
    address: checked.address, main, snapshot: access.data, failed: access.isError,
  });
  // Only limits read from the chain go through without a tick; unknown or no limits need one.
  const canUse = limits && (limits.state === "known" || ((limits.state === "unknown" || limits.state === "unlimited") && accepted));

  const use = async () => {
    if (!checked || !canUse || busy) return;
    setBusy(true);
    setProblem(null);
    try { await onImport(checked.mnemonic); }
    catch { setProblem(S.addFailed); }
    finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-3">
    <h2 className="font-semibold">{S.importTitle}</h2>
    <p className="text-sm text-muted">{S.importIntro}</p>
    <label className="text-sm flex flex-col gap-1">{S.phrase}
      <textarea value={words} rows={3} disabled={busy}
        onChange={(e) => { setWords(e.target.value); setChecked(null); setAccepted(false); }}
        className="w-full bg-surface-2 border border-border rounded-xl p-3 text-sm outline-none focus:border-accent mono" />
    </label>
    {problem && <p role="alert" className="text-sm text-down">{problem}</p>}
    {!checked && <Button full onClick={check}>{S.checkKey}</Button>}
    {limits?.state === "checking" && <p role="status" className="text-sm">{S.checkingKey}</p>}
    {limits?.state === "known" && access.data && <>
      <p className="text-sm">{S.knownLimits}</p>
      <DevicePermissions scope={limits.scope} block={access.data.block} dailyWindow={access.data.dailyWindow} assets={assets ?? []} />
    </>}
    {limits?.state === "unlimited" && <>
      <p className="text-sm">{S.unlimited}</p>
      <label className="text-sm flex gap-2 items-start">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>{S.acceptUnlimited}</span>
      </label>
    </>}
    {limits?.state === "unknown" && <>
      <p className="text-sm">{limits.why === "no_wallet" ? S.noWallet : limits.why === "read_failed" ? S.readFailed : S.notLinked}</p>
      <label className="text-sm flex gap-2 items-start">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>{S.acceptUnknown}</span>
      </label>
    </>}
    {limits && limits.state !== "checking" && <Button full onClick={use} disabled={!canUse || busy}>{S.useKey}</Button>}
    <p className="text-xs text-muted text-center">{C.backupFile}</p>
  </div>;
}
