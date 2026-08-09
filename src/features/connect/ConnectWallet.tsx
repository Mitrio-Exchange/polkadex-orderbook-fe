import { useMemo, useState } from "react";
import { mnemonicGenerate } from "@polkadot/util-crypto";
import { useExtensions, useExtensionAccounts } from "@aksumite/react-providers";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useNavigate } from "react-router-dom";
import {
  RiWallet3Line,
  RiShieldKeyholeLine,
  RiArrowLeftLine,
  RiCheckLine,
  RiFileCopyLine,
} from "@remixicon/react";
import { toast } from "sonner";

import { Modal, Button, Spinner, cn } from "@/ui";
import { trunc, copy } from "@/lib/format";

type Step = "extensions" | "accounts" | "trading" | "creating" | "done" | "advanced";

/**
 * Redesigned, one-account onboarding. Wired to the real connectWalletProvider:
 *  - select extension  → onSelectExtension
 *  - select funding account → onSelectWallet
 *  - trading key is created in one tap (generate mnemonic → onImportFromMnemonic),
 *    or an existing one is selected. Seed/file import live under "Advanced".
 */
export function ConnectWallet() {
  const { connectExtension, onToogleConnectExtension } = useSettingsProvider();
  return (
    <Modal
      open={!!connectExtension}
      onClose={() => onToogleConnectExtension(false)}
      title="Connect Wallet"
    >
      <ConnectFlow onClose={() => onToogleConnectExtension(false)} />
    </Modal>
  );
}

function ConnectFlow({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("extensions");
  const [mnemonic, setMnemonic] = useState("");
  const [seedInput, setSeedInput] = useState("");
  const [busy, setBusy] = useState(false);

  const { extensionsStatus } = useExtensions() as { extensionsStatus: Record<string, string> };
  const { extensionAccounts } = useExtensionAccounts() as { extensionAccounts: any[] };
  const {
    selectedExtension,
    onSelectExtension,
    onSelectWallet,
    localTradingAccounts,
    onSelectTradingAccount,
    onImportFromMnemonic,
  } = useConnectWalletProvider();

  const extensions = useMemo(
    () => Object.entries(extensionsStatus || {}).map(([id, status]) => ({ id, status })),
    [extensionsStatus]
  );

  const fundingAccounts = useMemo(
    () =>
      (extensionAccounts || []).filter(
        (a) => !selectedExtension?.id || a.source === selectedExtension.id
      ),
    [extensionAccounts, selectedExtension]
  );

  const finish = () => {
    onClose();
    navigate("/trading/PDEXUSDT");
  };

  /* one-tap: generate a fresh trading key */
  async function createTradingAccount() {
    setBusy(true);
    setStep("creating");
    try {
      const m = mnemonicGenerate();
      setMnemonic(m);
      await onImportFromMnemonic?.({ mnemonic: m, name: "Trading account", password: "" });
      setStep("done");
    } catch (e: any) {
      toast.error("Could not create trading account", { description: e?.message });
      setStep("trading");
    } finally {
      setBusy(false);
    }
  }

  async function importSeed() {
    if (seedInput.trim().split(/\s+/).length < 12) {
      toast.error("Enter a valid 12/24-word recovery phrase");
      return;
    }
    setBusy(true);
    try {
      await onImportFromMnemonic?.({
        mnemonic: seedInput.trim(),
        name: "Imported account",
        password: "",
      });
      toast.success("Trading account imported");
      finish();
    } catch (e: any) {
      toast.error("Import failed", { description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  /* ---------- render ---------- */
  if (step === "extensions")
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted -mt-1 mb-1">
          Connect a Polkadot wallet. We set up your trading account automatically - no
          seed phrases or extra steps.
        </p>
        {extensions.length === 0 && (
          <div className="text-sm text-muted bg-surface-2 border border-border rounded-xl p-4">
            No wallet extension detected. Install Talisman, SubWallet, Nova or Polkadot.js,
            then reload.
          </div>
        )}
        {extensions.map((ext) => (
          <button
            key={ext.id}
            onClick={() => {
              onSelectExtension?.({ id: ext.id, title: ext.id } as any);
              setStep("accounts");
            }}
            className="flex items-center gap-3 p-3.5 border border-border rounded-xl hover:border-accent hover:bg-surface-2 transition text-left"
          >
            <div className="grid place-items-center w-9 h-9 rounded-lg bg-surface-2">
              <RiWallet3Line className="w-5 h-5 text-accent-2" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-sm capitalize">{ext.id}</div>
              <div className="text-xs text-muted">
                {ext.status === "connected" ? "Detected" : ext.status}
              </div>
            </div>
            <span className="text-muted">›</span>
          </button>
        ))}
        <button
          className="text-xs text-accent-2 font-semibold mt-1"
          onClick={() => setStep("advanced")}
        >
          Advanced: import / recovery options
        </button>
      </div>
    );

  if (step === "accounts")
    return (
      <div className="flex flex-col gap-3">
        <BackBtn onClick={() => setStep("extensions")} label="Choose account" />
        {fundingAccounts.length === 0 && (
          <div className="text-sm text-muted bg-surface-2 border border-border rounded-xl p-4">
            No accounts shared from this wallet. Open the extension and grant access, then
            reload.
          </div>
        )}
        {fundingAccounts.map((a) => (
          <button
            key={a.address}
            onClick={async () => {
              setBusy(true);
              try {
                await onSelectWallet?.(a);
                setStep(localTradingAccounts?.length ? "trading" : "creating");
                if (!localTradingAccounts?.length) await createTradingAccount();
              } finally {
                setBusy(false);
              }
            }}
            className="flex items-center gap-3 p-3.5 border border-border rounded-xl hover:border-accent hover:bg-surface-2 transition text-left"
          >
            <div className="grid place-items-center w-9 h-9 rounded-full bg-accent" />
            <div className="flex-1">
              <div className="font-semibold text-sm">{a.name || "Account"}</div>
              <div className="text-xs text-muted mono">{trunc(a.address)}</div>
            </div>
            <span className="text-muted">›</span>
          </button>
        ))}
      </div>
    );

  if (step === "trading")
    return (
      <div className="flex flex-col gap-3">
        <BackBtn onClick={() => setStep("accounts")} label="Trading account" />
        <p className="text-sm text-muted -mt-1">
          Select a trading account or create a new one.
        </p>
        {(localTradingAccounts || []).map((t: any) => (
          <button
            key={t.address}
            onClick={() => {
              onSelectTradingAccount?.(t);
              finish();
            }}
            className="flex items-center gap-3 p-3.5 border border-border rounded-xl hover:border-accent hover:bg-surface-2 transition text-left"
          >
            <RiShieldKeyholeLine className="w-5 h-5 text-accent-2" />
            <div className="flex-1">
              <div className="font-semibold text-sm">{t.meta?.name || "Trading account"}</div>
              <div className="text-xs text-muted mono">{trunc(t.address)}</div>
            </div>
          </button>
        ))}
        <Button full onClick={createTradingAccount} disabled={busy}>
          Create new trading account
        </Button>
      </div>
    );

  if (step === "creating")
    return (
      <div className="flex flex-col items-center text-center py-6 gap-3">
        <Spinner />
        <div className="font-semibold">Setting up your trading account…</div>
        <p className="text-sm text-muted max-w-xs">
          Generating a secure signing key so you can trade without pop-ups. No action
          needed.
        </p>
      </div>
    );

  if (step === "done")
    return (
      <div className="flex flex-col items-center text-center py-4 gap-3">
        <div className="grid place-items-center w-14 h-14 rounded-full bg-up text-white text-2xl">
          <RiCheckLine />
        </div>
        <div className="font-bold text-lg">You're ready to trade</div>
        {mnemonic && (
          <div className="w-full text-left">
            <p className="text-xs text-muted mb-1.5">
              Back up this recovery phrase. It restores your trading account on another
              device.
            </p>
            <div className="flex items-start gap-2 bg-surface-2 border border-border rounded-xl p-3">
              <span className="mono text-xs flex-1">{mnemonic}</span>
              <button
                onClick={async () => (await copy(mnemonic)) && toast.success("Copied")}
                className="text-muted hover:text-text"
              >
                <RiFileCopyLine className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <div className="flex gap-2 w-full mt-1">
          <Button full variant="secondary" onClick={onClose}>
            Deposit later
          </Button>
          <Button full onClick={finish}>
            Start trading
          </Button>
        </div>
      </div>
    );

  /* advanced */
  return (
    <div className="flex flex-col gap-3">
      <BackBtn onClick={() => setStep("extensions")} label="Advanced" />
      <p className="text-sm text-muted -mt-1">
        Restore an existing trading account from its recovery phrase.
      </p>
      <textarea
        value={seedInput}
        onChange={(e) => setSeedInput(e.target.value)}
        rows={3}
        placeholder="Enter 12 or 24-word recovery phrase"
        className="w-full bg-surface-2 border border-border rounded-xl p-3 text-sm outline-none focus:border-accent mono"
      />
      <Button full onClick={importSeed} disabled={busy}>
        {busy ? "Importing…" : "Import account"}
      </Button>
      <p className="text-xs text-muted text-center">
        File and Google Drive import are also supported via the account menu after connecting.
      </p>
    </div>
  );
}

function BackBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className={cn("flex items-center gap-2 text-sm font-semibold")}>
      <RiArrowLeftLine className="w-4 h-4 text-muted" /> {label}
    </button>
  );
}
