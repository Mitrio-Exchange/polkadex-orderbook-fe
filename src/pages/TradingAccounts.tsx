import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useUserAccounts } from "@aksumite/react-providers";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiShieldKeyholeLine, RiDownload2Line, RiUpload2Line, RiDeleteBinLine } from "@remixicon/react";
import { toast } from "sonner";

import { TERMS } from "@/copy/terms";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button, Input, Field } from "@/ui";
import { trunc } from "@/lib/format";
import { classifyTradingAccounts } from "@/lib/account/tradingAccounts";
import { canExport, describeExportError } from "@/lib/account/backup";
import {
  type DecodedBackup,
  type ParseResult,
  alreadyImported,
  describeImportError,
  parseBackupFile,
} from "@/lib/account/importBackup";
import {
  describeRemoval,
  needsTypedConfirmation,
  proxySlots,
  slotLimitMessage,
  type RemovalKind,
} from "@/lib/account/removal";
import { pairOrUndefined } from "@orderbook/core/helpers/keyringPair";
import { useDeviceAccess } from "@orderbook/core/hooks/useDeviceAccess";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import type { DeviceAccessSnapshot } from "@orderbook/core/utils/orderbookService/venue/deviceAccess";
import { sameAccount } from "@/venue/codec";
import { KeyLock } from "@/components/account/KeyLock";
import { UnlockModal } from "@/components/account/UnlockModal";
import { KEY_LOCK as K } from "@/copy/keyLock";
import { passkeyLockOf } from "@/lib/account/passkey";
import { DevicePermissions } from "@/components/account/DevicePermissions";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import { deviceAmountText } from "@/lib/account/deviceScope";
import { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { DeviceRemovalStatus } from "@/components/account/DeviceRemovalStatus";
import { RemovalRecoveryFile } from "@/components/account/RemovalRecoveryFile";
import { describeRemovalFeeError, describeRemovalRequestError, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import { backupPasswordIssue } from "@/lib/account/downloadBackup";
import { useRemovalFee } from "@orderbook/core/hooks/useRemovalFee";
import { removalFeeFresh, type RemovalFeeQuote } from "@/lib/account/removalFee";

/**
 * Trading accounts: what exists, what can sign here, and how to get a key out.
 *
 * WHY THIS SCREEN HAD TO EXIST
 * MM shipped a message telling users whose key lives in another browser to
 * bring a backup here - while offering no way to produce one. Export was
 * present in the data layer and reachable from nothing. So the instruction was
 * unactionable for everyone past the creation screen, which is where the
 * mnemonic is shown once and never again.
 *
 * The three states come from `tradingAccounts.ts` and are not merged here: an
 * account registered on chain whose key is elsewhere is listed, explained, and
 * not offered an export button, because the file cannot be produced from this
 * browser.
 */
export function TradingAccounts() {
  const { selectedAddresses: { mainAddress } } = useProfile();
  return (
    <Page className="max-w-2xl !px-[16px] [overflow-wrap:anywhere]">
      <PageTitle
        title={TERMS.thisDevice}
        subtitle={T.intro}
      />
      <ConnectGate label={T.connectKeys}>
        <div className="flex flex-col gap-3">
          <AccountList mainAddress={mainAddress} />
          <ImportBackup key={mainAddress} />
        </div>
      </ConnectGate>
    </Page>
  );
}

function AccountList({ mainAddress }: { mainAddress: string }) {
  const access = useDeviceAccess(mainAddress, { errorShownInline: true });
  const statusId = useId();
  const actionId = useId();
  const returnFocus = useRef<string | null>(null);
  const [manualRead, setManualRead] = useState<{ main: string; at: number }>();
  const announce = manualRead?.main === mainAddress && manualRead.at === access.dataUpdatedAt;
  const check = async () => {
    if (document.activeElement?.id === actionId) returnFocus.current = mainAddress;
    const result = await access.refetch();
    if (result.isSuccess) setManualRead({ main: mainAddress, at: result.dataUpdatedAt });
  };
  // Disabling the button drops keyboard focus. Follow only a requested check,
  // never a background poll, a different wallet or a reader who has moved on.
  useEffect(() => {
    if (returnFocus.current !== mainAddress) returnFocus.current = null;
    if (!returnFocus.current) return;
    const button = document.getElementById(actionId);
    if (!access.isFetching) returnFocus.current = null;
    if (!button || (document.activeElement !== document.body && document.activeElement !== button)) return;
    if (!access.isFetching) button.focus({ preventScroll: true });
    button.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }, [mainAddress, access.isFetching, access.dataUpdatedAt, access.errorUpdatedAt, actionId]);
  const recovery = useDeviceRemovalRecovery(mainAddress);
  const chainBlocked = recovery.loading || recovery.failed || !!recovery.attempt || recovery.busy;
  const removalStatus = <><DeviceRemovalStatus recovery={recovery} />
    <RemovalRecoveryFile key={mainAddress} main={mainAddress} recovery={recovery} /></>;
  // A failed refresh must not leave cached permissions looking current.
  if (access.isError) return <div className="flex flex-col gap-3">
    {removalStatus}
    <Card className="px-[8px] py-[16px] sm:px-[16px] flex flex-col gap-3">
      <p id={statusId} role="alert">{T.failed}</p>
      <Button className="device-status-action trade-focus min-h-[44px]" aria-describedby={statusId}
        id={actionId} onClick={check} disabled={access.isFetching}>
        {access.isFetching ? T.checking : T.retry}
      </Button>
    </Card>
    <LoadedAccounts key={mainAddress} snapshot={null} chainBlocked={chainBlocked} />
  </div>;
  if (!access.data) return <div className="flex flex-col gap-3">
    {removalStatus}
    <p role="status">{T.loading}</p>
    <LoadedAccounts key={mainAddress} snapshot={null} chainBlocked loading />
  </div>;
  return <div className="flex flex-col gap-3">
    {removalStatus}
    <div className="text-xs text-muted flex flex-col gap-2">
      <p id={statusId} role={announce ? "status" : undefined}>{T.checked(deviceAmountText(access.data.block, 0))}</p>
      <p>{T.source}</p><p>{T.lag}</p>
      <Button variant="secondary" size="sm" className="device-status-action trade-focus self-start min-h-[44px]"
        aria-describedby={statusId} id={actionId} onClick={check} disabled={access.isFetching}>
        {access.isFetching ? T.checking : T.refresh}
      </Button>
    </div>
    <LoadedAccounts key={mainAddress} snapshot={access.data} chainBlocked={chainBlocked} />
  </div>;
}

const matches = (a: string, b: string | undefined) => {
  try { return !!b && sameAccount(a, b); } catch { return false; }
};

function LoadedAccounts({ snapshot, chainBlocked, loading = false }: { snapshot: DeviceAccessSnapshot | null; chainBlocked: boolean; loading?: boolean }) {
  const { wallet } = useUserAccounts();
  const { assets } = useOrderbookService();
  const { onToogleConnectExtension } = useSettingsProvider();
  const {
    selectedAddresses: { tradeAddress, mainAddress },
  } = useProfile();
  const {
    localTradingAccounts,
    onExportTradeAccount,
    onRemoveTradingAccountFromDevice,
    onRemoveTradingAccountFromChain,
    selectedWallet,
  } = useConnectWalletProvider() as {
    localTradingAccounts?: { address?: string; meta?: { name?: string } }[];
    onExportTradeAccount?: (v: { account: unknown; password: string; backupPassword: string }) => void;
    onRemoveTradingAccountFromDevice?: (address: string) => Promise<void>;
    onRemoveTradingAccountFromChain?: (v: {
      proxy: string;
      selectedWallet?: unknown;
      review: RemovalFeeQuote;
    }) => Promise<RemovalAttempt>;
    selectedWallet?: unknown;
  };

  const entries = useMemo(
    () =>
      classifyTradingAccounts({
        // Match by account bytes, but preserve the local spelling for keyring operations.
        registered: snapshot?.devices.map((d) => localTradingAccounts?.find((p) => matches(d.address, p.address))?.address ?? d.address),
        localPairs: localTradingAccounts,
      }),
    [snapshot?.devices, localTradingAccounts]
  );

  const shortLabels = new Set<string>();
  const ambiguous = new Set<string>();
  for (const { address } of entries) {
    const label = trunc(address, 10, 8);
    if (shortLabels.has(label)) ambiguous.add(label);
    shortLabels.add(label);
  }

  const slots = snapshot && proxySlots(snapshot.devices.length, snapshot.maxProxies);
  const [removing, setRemoving] = useState<{ address: string; kind: RemovalKind } | null>(null);
  const [sending, setSending] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [password, setPassword] = useState("");
  const [backupPassword, setBackupPassword] = useState("");
  const [backupConfirm, setBackupConfirm] = useState("");
  const [problem, setProblem] = useState<{ message: string } | null>(null);
  const error = problem?.message;
  const setError = (message: string | null) => setProblem(message ? { message } : null);
  const activeKeyName = useRef<HTMLDivElement>(null);
  const removalTrigger = useRef<HTMLButtonElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const unlockId = useId();
  const unlockFailed = error === R.unlockFailed;
  const unlockHelpId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const helpId = useId();
  const alertId = useId();
  const weak = error === R.backupPasswordHelp;
  const mismatch = error === R.backupMismatch;

  useEffect(() => {
    if (!problem) return;
    document.getElementById(weak ? passwordId : mismatch ? confirmId : unlockFailed ? unlockId : alertId)?.focus();
  }, [problem, weak, mismatch, unlockFailed, unlockId, passwordId, confirmId, alertId]);

  const closeExport = () => {
    setExporting(null);
    setPassword("");
    setBackupPassword("");
    setBackupConfirm("");
    setError(null);
    trigger.current?.focus();
  };

  const doExport = (address: string) => {
    setError(null);
    const issue = backupPasswordIssue(backupPassword, backupConfirm);
    if (issue) { setError(issue); return; }
    const pair = pairOrUndefined(wallet, address);
    if (!pair) {
      setError(R.backupKeyMissing);
      return;
    }
    if (!onExportTradeAccount) { setError(R.backupUnavailable); return; }
    try {
      onExportTradeAccount({ account: pair, password, backupPassword });
      closeExport();
      toast.success(R.backupStarted);
    } catch (cause) {
      setError(describeExportError(cause));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {slots && <div className="text-xs text-muted">
        {T.slots(String(slots.used), String(slots.total))}
      </div>}
      {slots && slotLimitMessage(slots) && (
        <p className="text-xs text-muted bg-surface-2 border border-border rounded-xl p-3">
          {slotLimitMessage(slots)}
        </p>
      )}
      {snapshot && entries.length === 0 && <Card className="p-6 text-sm text-muted flex flex-col gap-3">
        <p>{T.empty}</p>
        <Button onClick={() => onToogleConnectExtension(true)}>{T.setup}</Button>
      </Card>}

      {entries.map((e) => {
        const local = e.state !== "elsewhere";
        const installed = snapshot?.devices.find((d) => matches(d.address, e.address));
        const isSelected = matches(e.address, tradeAddress);
        const pair = pairOrUndefined(wallet, e.address);
        const byPasskey = !!passkeyLockOf(pair?.meta);
        const closed = byPasskey && !!pair?.isLocked;
        const shortLabel = trunc(e.address, 10, 8);
        const keyLabel = ambiguous.has(shortLabel) ? e.address : shortLabel;
        return (
          <Card key={e.address} className="p-[16px] flex flex-col gap-3">
            <div className="grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-[12px]">
              <RiShieldKeyholeLine className="w-[20px] h-[20px] text-muted mt-0.5" />
              <div className="flex-1 min-w-0">
                <div
                  ref={removing?.address === e.address ? activeKeyName : undefined}
                  tabIndex={-1}
                  className="font-semibold text-sm flex flex-wrap items-center gap-2 [overflow-wrap:anywhere]"
                >
                  {e.name || S.deviceKey}
                  {isSelected && (
                    <span className="text-xs text-text border border-structure rounded px-1.5 py-0.5">
                      {T.selected}
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted mono break-all">{keyLabel}</div>
                <div className="text-xs text-muted mt-1">{loading ? T.here : !snapshot ? T.chainUnknown : !installed ? T.notLinked : local ? T.here : T.elsewhere}</div>
              </div>
              {canExport(local) && (
                <Button
                  variant="secondary"
                  aria-expanded={exporting === e.address}
                  className="device-backup-action col-start-2 sm:col-start-auto justify-self-start min-h-[44px]"
                  onClick={event => {
                    trigger.current = event.currentTarget;
                    setExporting(exporting === e.address ? null : e.address);
                    setPassword("");
                    setBackupPassword("");
                    setBackupConfirm("");
                    setError(null);
                  }}
                >
                  <RiDownload2Line className="w-[16px] h-[16px] shrink-0" /> {R.backUp}
                </Button>
              )}
            </div>

            {installed && snapshot && <DevicePermissions keyLabel={keyLabel} scope={installed.scope} block={snapshot.block}
              dailyWindow={snapshot.dailyWindow} assets={assets} />}
            {local && !loading && <KeyLock address={e.address} />}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {local && !loading && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="device-removal-action trade-focus min-h-[44px]"
                  aria-expanded={removing?.address === e.address && removing.kind === "device"}
                  onClick={event => {
                    removalTrigger.current = event.currentTarget;
                    setRemoving(
                      removing?.address === e.address && removing.kind === "device"
                        ? null
                        : { address: e.address, kind: "device" }
                    );
                  }}
                >
                  <RiDeleteBinLine aria-hidden="true" className="w-[16px] h-[16px] shrink-0" /> {T.removeHere}
                </Button>
              )}
              {installed && <Button
                size="sm"
                variant="ghost"
                disabled={chainBlocked || sending}
                title={chainBlocked ? R.blocked : undefined}
                className="device-removal-action trade-focus min-h-[44px]"
                aria-expanded={removing?.address === e.address && removing.kind === "chain"}
                onClick={event => {
                  removalTrigger.current = event.currentTarget;
                  setRemoving(
                    removing?.address === e.address && removing.kind === "chain"
                      ? null
                      : { address: e.address, kind: "chain" }
                  );
                }}
              >
                {T.removeExchange}
              </Button>}
            </div>

            {removing?.address === e.address && (removing.kind === "device" || installed) && (
              <RemovalConfirm
                key={`${removing.kind}:${e.address}`}
                kind={removing.kind}
                main={mainAddress}
                proxy={e.address}
                blocked={removing.kind === "chain" && chainBlocked}
                endsSession={isSelected}
                onCancel={() => {
                  setRemoving(null);
                  if (removalTrigger.current?.disabled) activeKeyName.current?.focus();
                  else removalTrigger.current?.focus();
                }}
                onConfirm={async (review) => {
                  setSending(true);
                  try {
                    if (removing.kind === "device") {
                      if (!onRemoveTradingAccountFromDevice) throw new Error(R.removeUnavailable);
                      try {
                        await onRemoveTradingAccountFromDevice(e.address);
                      } catch {
                        // The key may already be gone if session cleanup failed.
                        throw new Error(R.removalUnknown);
                      }
                      toast.success(R.removedHere);
                    } else {
                      if (!onRemoveTradingAccountFromChain) throw new Error(R.wrongWallet);
                      if (!review) throw new Error(R.feeExpired);
                      try {
                        await onRemoveTradingAccountFromChain({
                          proxy: e.address,
                          selectedWallet,
                          review,
                        });
                      } catch (cause) {
                        throw new Error(describeRemovalRequestError(cause));
                      }
                    }
                    setRemoving(null);
                  } finally { setSending(false); }
                }}
              />
            )}

            {exporting === e.address && closed && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <Button className="min-h-[44px]" size="sm" onClick={() => setOpening(true)}>{K.openBackup}</Button>
                <UnlockModal open={opening} account={pair} purpose={K.openForBackup}
                  onClose={() => setOpening(false)} onUnlocked={() => setOpening(false)} />
              </div>
            )}
            {exporting === e.address && !closed && (
              <div className="device-backup-form flex flex-col gap-2 border-t border-border pt-3">
                <p className="text-xs text-muted">
                  {R.backupHelp} {R.backupRisk}
                </p>
                {!byPasskey && <><Field label={R.unlockPassword}>
                  <Input
                    type="password"
                    className="min-h-[44px]"
                    autoFocus
                    value={password}
                    onChange={(ev) => {
                      setPassword(ev.target.value);
                      if (unlockFailed || error === R.backupFailed) setError(null);
                    }}
                    id={unlockId}
                    aria-invalid={unlockFailed}
                    aria-describedby={unlockFailed ? alertId : unlockHelpId}
                  />
                </Field>
                <p id={unlockHelpId} className="text-xs text-muted">{R.unlockHelp}</p></>}
                <Field label={R.backupPassword}>
                  <Input id={passwordId} className="min-h-[44px]" type="password" autoComplete="new-password"
                    aria-invalid={weak} aria-describedby={helpId} value={backupPassword}
                    onChange={(ev) => { setBackupPassword(ev.target.value); if (!unlockFailed) setError(null); }} />
                </Field>
                <p id={helpId} role={weak ? "alert" : undefined} className={weak ? "text-xs text-text border-l-2 border-attention/45 pl-2" : "text-xs text-muted"}>{R.backupPasswordHelp}</p>
                <Field label={R.backupConfirm}>
                  <Input id={confirmId} className="min-h-[44px]" type="password" autoComplete="new-password"
                    aria-invalid={mismatch} aria-describedby={mismatch ? alertId : undefined} value={backupConfirm}
                    onChange={(ev) => { setBackupConfirm(ev.target.value); if (!weak && !unlockFailed) setError(null); }} />
                </Field>
                {error && !weak && (
                  <p id={alertId} tabIndex={-1} role="alert" className="text-xs text-failure">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button className="device-backup-action min-h-[44px]" variant="ghost" onClick={closeExport}>
                    {R.fileCancel}
                  </Button>
                  {/* Give Download up to 4rem before using the usual side padding. */}
                  <Button className="device-backup-action min-h-[44px] !px-[clamp(4px,50%_-_2rem,12px)]" onClick={() => doExport(e.address)}>
                    {R.downloadBackup}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// Only the most recently chosen file can be submitted. File reads can finish
// out of order, even after the form has been closed and reopened.
function ImportBackup() {
  const { onImportFromFile } = useConnectWalletProvider();
  const { isReady, localAddresses } = useUserAccounts();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [fileName, setFileName] = useState("");
  const [backup, setBackup] = useState<DecodedBackup | null>(null);
  const readVersion = useRef(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const triggerId = useId();
  const helpId = useId();
  const errorId = useId();
  const passwordId = useId();
  const hintId = useId();
  const submitId = useId();
  const fileId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const progress = useRef<HTMLParagraphElement>(null);
  const wasOpen = useRef(false);
  const passwordError = error === R.wrongFilePassword || error === R.needsFilePassword;
  const fileError = !!error && (!backup || error === R.unsupportedBackup);

  useEffect(() => {
    if (open) fileInput.current?.focus();
    else if (wasOpen.current && document.activeElement === document.body) {
      document.getElementById(triggerId)?.focus();
    }
    wasOpen.current = open;
  }, [open, triggerId]);

  useEffect(() => {
    if (!error && !busy) return;
    // Keep the active field and the start of the message together. The reader
    // may already have moved elsewhere during a file read or restore.
    const active = document.activeElement;
    const field = fileError ? fileInput.current : document.getElementById(passwordError ? passwordId : errorId);
    if (active !== document.body && active?.id !== submitId && active !== field) return;
    const target = busy ? progress.current : field;
    if (!busy) target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }, [busy, error, errorId, fileError, passwordError, passwordId, submitId]);

  const reset = () => {
    readVersion.current++;
    setOpen(false);
    setPassword("");
    setBackup(null);
    setFileName("");
    setReading(false);
    setError(null);
  };

  const chooseFile = async (input: HTMLInputElement) => {
    const version = ++readVersion.current;
    const file = input.files?.[0];
    setFileName(file?.name ?? "");
    setBackup(null);
    setPassword("");
    setError(null);
    setReading(!!file);
    if (!file) return;

    let parsed: ParseResult;
    try {
      parsed = parseBackupFile(await file.text());
    } catch {
      parsed = { ok: false, message: R.cannotReadBackup };
    }
    if (version !== readVersion.current) return;
    setReading(false);
    if (parsed.ok) {
      setBackup(parsed.file);
    } else {
      setFileName("");
      input.value = ""; // Allow the same file to be chosen again after a failed read.
      setError(parsed.message);
    }
  };

  const submit = async () => {
    if (!backup || !isReady || busy) return;
    setError(null);
    if (alreadyImported(backup.address, localAddresses)) {
      setError(R.alreadyHere);
      return;
    }

    if (!onImportFromFile) {
      setError(R.restoreUnavailable);
      return;
    }
    setBusy(true);
    try {
      await onImportFromFile({ file: backup, password });
      toast.success(R.restoredHere);
      reset();
    } catch (e) {
      setError(describeImportError(e));
    } finally {
      setBusy(false);
    }
  };

  const problem = error && (
    <p id={errorId} tabIndex={-1} role="alert" className="text-xs text-failure">
      {error}
    </p>
  );

  if (!open) {
    return (
      <Button id={triggerId} variant="ghost" onClick={() => setOpen(true)}
        className="device-backup-action trade-focus self-start min-h-[44px]">
        <RiUpload2Line className="w-[16px] h-[16px] shrink-0" /> {R.restore}
      </Button>
    );
  }

  return (
    <Card className="device-backup-form device-restore-form px-[8px] sm:px-[16px] py-4 flex flex-col gap-3">
      <div className="text-sm font-semibold">{R.restore}</div>
      <p id={helpId} className="text-xs text-muted">
        {R.restoreHelp}
      </p>

      <div className="text-xs flex flex-col gap-1.5 min-w-0">
        <label htmlFor={fileId} className="text-muted font-semibold">{R.restoreFile}</label>
        {/* The native control handles focus, keyboard, selection and cancellation.
            Its visual label and value can wrap independently of browser chrome. */}
        <div className="relative flex items-center justify-center min-h-[44px] rounded-xl border border-muted bg-surface-2 px-[8px] py-[8px] text-center font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current has-[:disabled]:opacity-50">
          <span aria-hidden="true">{R.chooseBackup}</span>
          <input
            id={fileId}
            ref={fileInput}
            type="file"
            aria-invalid={fileError}
            aria-describedby={fileError ? `${helpId} ${errorId}` : helpId}
            accept="application/json,.json"
            disabled={busy}
            onChange={(e) => void chooseFile(e.currentTarget)}
            className="absolute inset-0 h-full w-full min-w-0 min-h-[44px] cursor-pointer opacity-0 disabled:cursor-default"
          />
        </div>
        {fileError && problem}
        <bdi aria-hidden="true" className="text-muted whitespace-break-spaces [overflow-wrap:anywhere]">{fileName || R.noBackupSelected}</bdi>
      </div>
      {reading && <p role="status" className="text-xs text-muted">{R.readingBackup}</p>}

      {backup && !busy && !isReady && <p role="status" className="text-xs text-muted">{R.checkingLocalKeys}</p>}
      <Field label={R.restorePassword}>
        <Input
          id={passwordId}
          type="password"
          className="trade-focus min-h-[44px]"
          aria-invalid={passwordError}
          aria-describedby={passwordError ? errorId : hintId}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setError(null);
          }}
          disabled={busy}
        />
      </Field>
      {passwordError && problem}
      <p id={hintId} className="text-xs text-muted">{R.filePasswordHint}</p>
      {busy && <p ref={progress} role="status" className="text-sm">{R.restoring}</p>}

      {!fileError && !passwordError && problem}

      <div className="flex flex-wrap justify-end gap-2">
        <Button className="device-backup-action trade-focus min-h-[44px]" variant="ghost" size="sm" onClick={reset} disabled={busy}>
          {R.fileCancel}
        </Button>
        <Button id={submitId} className="device-backup-action trade-focus min-h-[44px]" size="sm" onClick={submit} disabled={busy || !backup || !isReady}>
          {R.restoreKey}
        </Button>
      </div>
    </Card>
  );
}


/**
 * Confirm a removal, with friction proportional to what it costs.
 *
 * A typed word is required only for the removals that cannot be undone. Asking
 * for one every time teaches people to type it without reading, and then it is
 * not protecting anything.
 */
function RemovalConfirm({
  kind,
  main,
  proxy,
  blocked,
  endsSession,
  onCancel,
  onConfirm,
}: {
  kind: RemovalKind;
  main: string;
  proxy: string;
  blocked: boolean;
  endsSession: boolean;
  onCancel: () => void;
  onConfirm: (review?: RemovalFeeQuote) => void | Promise<void>;
}) {
  // `hasBackup` is deliberately false: we cannot know whether the user saved a
  // file, and assuming they did would soften a warning about something
  // irreversible on the strength of a guess.
  const d = describeRemoval(kind, { hasBackup: false });
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const fee = useRemovalFee(main, proxy, kind === "chain" && !blocked);
  const feeReady = kind !== "chain" || (!needsReview && !fee.isFetching && !fee.isError && fee.fresh);
  const refreshFee = () => { setTyped(""); setError(null); setNeedsReview(false); void fee.refetch(); };
  const local = kind === "device";
  const review = useRef<HTMLDivElement>(null);
  const ordersId = useId();
  const feeId = useId();
  const inputId = useId();
  const consequenceId = useId();
  const sessionId = useId();
  const description = local
    ? (endsSession ? `${consequenceId} ${sessionId}` : consequenceId)
    : `${consequenceId} ${ordersId} ${feeId}`;
  const failure = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (local) document.getElementById(inputId)?.focus();
    else review.current?.focus();
  }, [local, inputId]);
  useEffect(() => {
    if (error && !busy) failure.current?.focus();
  }, [error, busy]);
  const needsWord = needsTypedConfirmation(d);
  const ready = !needsWord || typed.trim().toUpperCase() === R.removeWord;

  return (
    <div ref={review} tabIndex={local ? undefined : -1} role="group" aria-label={d.label} className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="text-sm font-semibold">{d.label}</div>
      <p id={consequenceId} className="text-xs text-muted">{d.consequence}</p>
      {kind === "chain" && <>
        <p id={ordersId} className="text-xs text-muted">{R.orders}</p>
        <dl className="text-xs break-all"><dt>{R.owner}</dt><dd>{main}</dd><dt>{R.target}</dt><dd>{proxy}</dd></dl>
        {blocked ? <p id={feeId} className="text-xs">{R.blocked}</p>
          : needsReview ? null
          : fee.isFetching || !fee.data && !fee.isError ? <p id={feeId} role="status" className="text-xs">{R.feeLoading}</p>
          : fee.isError ? <p id={feeId} role="alert" className="text-xs text-failure">{describeRemovalFeeError(fee.error)}</p>
          : !fee.fresh ? <p id={feeId} role="alert" className="text-xs text-failure">{R.feeExpired}</p>
          : fee.data && <>
            <dl id={feeId} className="text-sm"><dt>{R.fee}</dt><dd className="font-semibold break-all">{deviceAmountText(fee.data.fee, fee.data.decimals)} {fee.data.symbol}</dd></dl>
            <p className="text-xs text-muted">{R.feeHelp}</p>
            <p className="text-xs text-muted">{fee.data.tokenSource === "node" ? R.feeNode : R.feeSettings}</p>
          </>}
        <p className="text-xs text-muted">{R.feeDeposit}</p>
        <Button variant="secondary" size="sm" className="device-removal-action trade-focus self-start min-h-[44px]" disabled={busy || fee.isFetching || blocked} onClick={refreshFee}>{R.feeRefresh}</Button>
      </>}
      {endsSession && kind === "device" && (
        <p id={sessionId} className="text-xs text-muted">
          {/* Otherwise they remove an account, get logged out, and assume
              something broke. */}
          {T.endLocal}
        </p>
      )}
      {needsWord && (
        <Field label={R.confirmRemove}>
          <Input
            id={inputId}
            className="device-removal-word trade-focus min-h-[44px]"
            aria-describedby={description}
            value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={R.removeWord} />
        </Field>
      )}
      {error && <p ref={failure} id={needsReview && !blocked ? feeId : undefined} tabIndex={-1} role="alert" className="text-xs text-failure">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button className="device-removal-action trade-focus min-h-[44px]" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          {R.fileCancel}
        </Button>
        <Button className="device-removal-action min-h-[44px]" variant="danger" size="sm" disabled={!ready || !feeReady || busy || blocked} onClick={async () => {
          if (kind === "chain" && !removalFeeFresh(fee.data)) { setNeedsReview(true); setError(R.feeExpired); return; }
          setBusy(true);
          setError(null);
          try { await onConfirm(kind === "chain" ? fee.data : undefined); }
          catch (err) {
            setError(err instanceof Error ? err.message : R.removeFailed);
            setTyped("");
            if (kind === "chain") setNeedsReview(true);
          } finally { setBusy(false); }
        }}>
          {busy ? (local ? R.removingHere : R.busy) : d.label}
        </Button>
      </div>
    </div>
  );
}
