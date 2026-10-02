import { useMemo, useState } from "react";
import { useUserAccounts } from "@aksumite/react-providers";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiShieldKeyholeLine, RiDownload2Line, RiUpload2Line, RiDeleteBinLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button, Input, Field } from "@/ui";
import { trunc } from "@/lib/format";
import { classifyTradingAccounts } from "@/lib/account/tradingAccounts";
import { canExport, describeExportError } from "@/lib/account/backup";
import {
  alreadyImported,
  describeImportError,
  parseBackupFile,
} from "@/lib/account/importBackup";
import {
  alsoEndsSession,
  describeRemoval,
  needsTypedConfirmation,
  proxySlots,
  slotLimitMessage,
  type RemovalKind,
} from "@/lib/account/removal";
import { pairOrUndefined } from "@orderbook/core/helpers/keyringPair";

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
  return (
    <Page className="max-w-2xl">
      <PageTitle
        title="Trading accounts"
        subtitle="The key that signs your orders lives in this browser only. Keep a backup."
      />
      <ConnectGate label="Connect to manage your trading accounts">
        <AccountList />
      </ConnectGate>
    </Page>
  );
}

function AccountList() {
  const { wallet } = useUserAccounts();
  const {
    selectedAddresses: { tradeAddress },
  } = useProfile();
  const {
    proxiesAccounts,
    localTradingAccounts,
    onExportTradeAccount,
    onImportFromFile,
    onRemoveTradingAccountFromDevice,
    onRemoveTradingAccountFromChain,
    selectedWallet,
  } = useConnectWalletProvider() as {
    proxiesAccounts?: string[];
    localTradingAccounts?: { address?: string; meta?: { name?: string } }[];
    onExportTradeAccount?: (v: { account: unknown; password: string }) => void;
    onImportFromFile?: (v: { file: unknown; password: string }) => Promise<void>;
    onRemoveTradingAccountFromDevice?: (address: string) => Promise<void>;
    onRemoveTradingAccountFromChain?: (v: {
      proxy: string;
      selectedWallet?: unknown;
    }) => Promise<void>;
    selectedWallet?: unknown;
  };

  const entries = useMemo(
    () =>
      classifyTradingAccounts({
        registered: proxiesAccounts,
        localPairs: localTradingAccounts,
      }),
    [proxiesAccounts, localTradingAccounts]
  );

  const slots = proxySlots((proxiesAccounts ?? []).length);
  const [removing, setRemoving] = useState<{ address: string; kind: RemovalKind } | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const doExport = (address: string) => {
    setError(null);
    const pair = pairOrUndefined(wallet, address);
    if (!pair) {
      setError("The key for this account is not in this browser.");
      return;
    }
    try {
      /*
        The provider's own export wraps its body in
        `catch (error) { console.log("error", error) }`, so a wrong password
        produces no file, no message and no clue - a button that appears broken
        rather than a password that was rejected. Unlocking here first means the
        failure surfaces where it can be shown.
      */
      if (pair.isLocked) pair.unlock(password);
      onExportTradeAccount?.({ account: pair, password });
      setExporting(null);
      setPassword("");
      toast.success("Backup file downloaded");
    } catch (e) {
      setError(describeExportError(e));
    }
  };

  const importSection = (
    <ImportBackup
      localAddresses={(localTradingAccounts ?? []).map((a) => a?.address)}
      onImport={onImportFromFile}
    />
  );

  if (entries.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Card className="p-6 text-center text-sm text-muted">
          {/* An empty state that names the next step, per UX learnings 5.3 -
              and here there are two next steps, because someone arriving on a
              new browser has an account already and needs the second one. */}
          No trading accounts in this browser. One is created the first time you
          trade, or you can restore a backup below.
        </Card>
        {importSection}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/*
        The limit is 3, read from ProxyLimit in the runtime rather than assumed.
        Shown always, not only when full: someone about to create their third
        account benefits more from knowing than someone who already cannot.
      */}
      <div className="text-xs text-muted">
        {slots.used} of {slots.total} trading accounts registered.
      </div>
      {slotLimitMessage(slots) && (
        <p className="text-xs text-muted bg-surface-2 border border-border rounded-xl p-3">
          {slotLimitMessage(slots)}
        </p>
      )}

      {entries.map((e) => {
        const usable = e.state === "usable";
        const isSelected = e.address === tradeAddress;
        return (
          <Card key={e.address} className="p-4 flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <RiShieldKeyholeLine className="w-5 h-5 text-accent-2 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm flex items-center gap-2">
                  {e.name || "Trading account"}
                  {isSelected && (
                    <span className="text-[10px] text-accent-2 border border-accent/40 rounded px-1.5 py-0.5">
                      In use
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted mono">{trunc(e.address, 10, 8)}</div>
                {e.note && <div className="text-xs text-muted mt-1">{e.note}</div>}
              </div>
              {canExport(usable) && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setExporting(exporting === e.address ? null : e.address);
                    setPassword("");
                    setError(null);
                  }}
                >
                  <RiDownload2Line className="w-3.5 h-3.5" /> Back up
                </Button>
              )}
            </div>

            {/*
              Two removals, never one button. Deleting the key here and
              revoking the account on chain differ in blast radius: the first
              affects this browser, the second every browser, forever. A user
              who means the first and gets the second has lost the account
              permanently having had no reason to expect it.
            */}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {usable && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setRemoving(
                      removing?.address === e.address && removing.kind === "device"
                        ? null
                        : { address: e.address, kind: "device" }
                    )
                  }
                >
                  <RiDeleteBinLine className="w-3.5 h-3.5" /> Remove from this browser
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setRemoving(
                    removing?.address === e.address && removing.kind === "chain"
                      ? null
                      : { address: e.address, kind: "chain" }
                  )
                }
              >
                Remove from the exchange
              </Button>
            </div>

            {removing?.address === e.address && (
              <RemovalConfirm
                kind={removing.kind}
                endsSession={alsoEndsSession(e.address, tradeAddress)}
                onCancel={() => setRemoving(null)}
                onConfirm={async () => {
                  try {
                    if (removing.kind === "device") {
                      await onRemoveTradingAccountFromDevice?.(e.address);
                      toast.success("Removed from this browser");
                    } else {
                      await onRemoveTradingAccountFromChain?.({
                        proxy: e.address,
                        selectedWallet,
                      });
                      toast.success("Removed from the exchange");
                    }
                    setRemoving(null);
                  } catch (err) {
                    // The chain's own words. "Inability to pay some fees" and
                    // "Cancelled" need different responses from the user.
                    toast.error("Could not remove", {
                      description: err instanceof Error ? err.message : undefined,
                    });
                  }
                }}
              />
            )}

            {exporting === e.address && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <p className="text-xs text-muted">
                  {/* States what the file is and what it is not, because a
                      downloaded key file is exactly the thing a user should be
                      careful with. */}
                  The file is encrypted with this account's password. Anyone who has
                  both the file and the password can place and cancel orders from
                  this account. They cannot withdraw your funds.
                </p>
                <Field label="Trading account password">
                  <Input
                    type="password"
                    autoFocus
                    value={password}
                    onChange={(ev) => setPassword(ev.target.value)}
                    placeholder="Leave blank if you did not set one"
                  />
                </Field>
                {error && (
                  <p role="alert" className="text-xs text-down">
                    {error}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setExporting(null)}>
                    Not now
                  </Button>
                  <Button size="sm" onClick={() => doExport(e.address)}>
                    Download backup
                  </Button>
                </div>
              </div>
            )}
          </Card>
        );
      })}
      {importSection}
    </div>
  );
}

/**
 * Restore a trading account from a backup file.
 *
 * The other half of export. Without it the export produces a file nobody can
 * load, which is worse than no export at all - it looks like a custody escape
 * hatch and is not one.
 *
 * Every refusal is specific. `useImportProxyAccount` reports all of them as
 * `console.log("Error", e)`, so wrong file, wrong shape, wrong password and
 * already-imported all arrive as the same nothing - and the last one then looks
 * exactly like the third, sending someone hunting for a password that was never
 * the problem.
 */
function ImportBackup({
  localAddresses,
  onImport,
}: {
  localAddresses: (string | undefined)[];
  onImport?: (v: { file: unknown; password: string }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [text, setText] = useState<string | null>(null);
  const [filename, setFilename] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setOpen(false);
    setPassword("");
    setText(null);
    setFilename(null);
    setError(null);
  };

  const submit = async () => {
    setError(null);
    if (!text) {
      setError("Choose a backup file first.");
      return;
    }

    const parsed = parseBackupFile(text);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }

    // Checked before attempting: re-importing is not an error and must not be
    // reported as one.
    if (alreadyImported(parsed.file.address, localAddresses)) {
      setError("This account is already in this browser. Nothing to restore.");
      return;
    }

    setBusy(true);
    try {
      await onImport?.({ file: parsed.file, password });
      toast.success("Trading account restored");
      reset();
    } catch (e) {
      setError(describeImportError(e));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className="self-start">
        <RiUpload2Line className="w-3.5 h-3.5" /> Restore from a backup file
      </Button>
    );
  }

  return (
    <Card className="p-4 flex flex-col gap-3">
      <div className="text-sm font-semibold">Restore from a backup file</div>
      <p className="text-xs text-muted">
        The .json file you exported from the browser that created this trading
        account, and the password that was set on it.
      </p>

      <label className="text-xs flex flex-col gap-1.5">
        <span className="text-muted font-semibold">Backup file</span>
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setError(null);
            if (!file) {
              setText(null);
              setFilename(null);
              return;
            }
            setFilename(file.name);
            try {
              setText(await file.text());
            } catch {
              // Reading can fail on a moved or permission-denied file, and
              // silence here would look like the picker did nothing.
              setText(null);
              setError("That file could not be read. Try choosing it again.");
            }
          }}
          className="text-xs"
        />
        {filename && <span className="text-muted">{filename}</span>}
      </label>

      <Field label="Password">
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Leave blank if the account had none"
        />
      </Field>

      {error && (
        <p role="alert" className="text-xs text-down">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={reset}>
          Not now
        </Button>
        <Button size="sm" onClick={submit} disabled={busy || !text}>
          {busy ? "Restoring..." : "Restore account"}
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
  endsSession,
  onCancel,
  onConfirm,
}: {
  kind: RemovalKind;
  endsSession: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  // `hasBackup` is deliberately false: we cannot know whether the user saved a
  // file, and assuming they did would soften a warning about something
  // irreversible on the strength of a guess.
  const d = describeRemoval(kind, { hasBackup: false });
  const [typed, setTyped] = useState("");
  const needsWord = needsTypedConfirmation(d);
  const ready = !needsWord || typed.trim().toUpperCase() === "REMOVE";

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="text-sm font-semibold">{d.label}</div>
      <p className="text-xs text-muted">{d.consequence}</p>
      {endsSession && (
        <p className="text-xs text-muted">
          {/* Otherwise they remove an account, get logged out, and assume
              something broke. */}
          This is the account you are currently trading with, so you will be
          disconnected.
        </p>
      )}
      {needsWord && (
        <Field label="Type REMOVE to confirm">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="REMOVE" />
        </Field>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Not now
        </Button>
        <Button variant="danger" size="sm" disabled={!ready} onClick={onConfirm}>
          {d.label}
        </Button>
      </div>
    </div>
  );
}
