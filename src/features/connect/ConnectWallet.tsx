import { useMemo, useState } from "react";
import { mnemonicGenerate } from "@polkadot/util-crypto";
import { useExtensions, useExtensionAccounts } from "@aksumite/react-providers";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { listExtensions } from "@/lib/connect/extensionList";
import { venueConfig, venueNative } from "@/config/venue";
import { getAddressFromMnemonic } from "@orderbook/core/helpers";
import { estimateDeviceSetup, refreshDeviceSetupFacts, useDeviceSetup } from "@orderbook/core/hooks/useDeviceSetup";
import type { DeviceApproval, DeviceSetupFacts } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { afterConnectPath } from "@/lib/connect/afterConnect";
import { DeviceSetup } from "./DeviceSetup";
import { classifyTradingAccounts } from "@/lib/account/tradingAccounts";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useLocation, useNavigate } from "react-router-dom";
import { defaultConfig } from "@orderbook/core/config";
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

type Step = "extensions" | "accounts" | "trading" | "setup" | "done" | "advanced";

/**
 * Redesigned, one-account onboarding. Wired to the real connectWalletProvider:
 *  - select extension  → onSelectExtension
 *  - select funding account → onSelectWallet
 *  - review a new device's scoped access, or select an existing key.
 *    Seed/file import live under "Advanced".
 */
export function ConnectWallet() {
  const { connectExtension, onToogleConnectExtension } = useSettingsProvider();
  return (
    <Modal
      open={!!connectExtension}
      onClose={() => onToogleConnectExtension(false)}
      title={C.title}
    >
      <ConnectFlow onClose={() => onToogleConnectExtension(false)} />
    </Modal>
  );
}

function SetupStep({ main, proxy, onBack, onConfirm }: {
  main: string; proxy: string; onBack: () => void;
  onConfirm: (approval: DeviceApproval, resumeProxy?: string) => Promise<void>;
}) {
  const setup = useDeviceSetup(main);
  const [freshFacts, setFreshFacts] = useState<DeviceSetupFacts>();
  if (setup.isError || !venueNative) return <div className="flex flex-col gap-3">
    <p role="alert">{T.loadFailed}</p>
    <Button onClick={() => setup.refetch()}>{T.retry}</Button>
    <Button variant="secondary" onClick={onBack}>{T.back}</Button>
  </div>;
  if (!setup.data) return <div role="status"><Spinner />{T.loading}</div>;
  const { facts, markets, pending } = setup.data;
  if (pending && !markets.some((m) => m.id.replace("-", "_") === pending.approval.scope.markets[0])) {
    return <div><p role="alert">{T.pendingPair}</p><Button variant="secondary" onClick={onBack}>{T.back}</Button></div>;
  }
  return <DeviceSetup markets={markets} facts={freshFacts ?? facts} native={venueNative}
    sponsorEnabled={venueConfig.ok && venueConfig.config.sponsoredRegistration === true}
    resume={pending?.approval} onBack={onBack}
    onEstimate={async (approval) => {
      const [nextFacts, fee] = await Promise.all([
        refreshDeviceSetupFacts(main), estimateDeviceSetup({ main, proxy, scope: approval.scope }),
      ]);
      setFreshFacts(nextFacts);
      return fee;
    }}
    onConfirm={(approval) => onConfirm(approval, approval.checkOnly ? pending?.proxy : undefined)} />;
}

function ConnectFlow({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState<Step>("extensions");
  const [mnemonic, setMnemonic] = useState("");
  const [seedInput, setSeedInput] = useState("");
  const [busy, setBusy] = useState(false);

  const { extensionsStatus } = useExtensions() as { extensionsStatus: Record<string, string> };
  const { extensionAccounts, connectExtensionAccounts } = useExtensionAccounts() as {
    extensionAccounts: any[]; connectExtensionAccounts: (id: string) => Promise<boolean>;
  };
  const [walletProblem, setWalletProblem] = useState<string | null>(null);
  const {
    selectedExtension,
    onSelectExtension,
    onSelectWallet,
    selectedWallet,
    onRegisterTradeAccount,
    localTradingAccounts,
    proxiesAccounts,
    onSelectTradingAccount,
    onImportFromMnemonic,
  } = useConnectWalletProvider();

  /*
    The list is filtered for USABILITY, not just presence.

    The provider marks `metamask-polkadot-snap` installed whenever MetaMask
    exists, whether or not the Polkadex snap is actually there. Selecting it
    took the provider's `!exists` branch - no enable call, no accounts, no
    error - and dropped the user on an empty "Choose account" screen.

    `window.injectedWeb3` is read here rather than inside the rule so the rule
    stays testable without a browser.
  */
  const extensions = useMemo(
    () =>
      listExtensions(
        extensionsStatus,
        (window as unknown as { injectedWeb3?: Record<string, unknown> })
          ?.injectedWeb3 ?? null
      ),
    [extensionsStatus]
  );

  const fundingAccounts = useMemo(
    () =>
      (extensionAccounts || []).filter(
        (a) => !selectedExtension?.id || a.source === selectedExtension.id
      ),
    [extensionAccounts, selectedExtension]
  );

  // A wallet shares its accounts only once it has allowed this site, so choosing it asks it to,
  // on the user's tap; one it has allowed already is not asked again.
  async function chooseExtension(ext: { id: string; title: string }) {
    setBusy(true);
    setWalletProblem(null);
    try {
      onSelectExtension?.({ id: ext.id, title: ext.title } as any);
      if (extensionsStatus[ext.id] !== "connected" && !(await connectExtensionAccounts(ext.id))) {
        setWalletProblem(T.walletRefused);
        return;
      }
      setStep("accounts");
    } finally {
      setBusy(false);
    }
  }

  const finish = () => {
    onClose();
    // Someone who connected from a page stays on it, with the amount they
    // typed (review 2026-11-18, 3.1 C5). Only from a bare redirect path, the
    // CONFIGURED landing pair, like the nav and the "/" redirect - never a
    // hard-coded one. See lib/connect/afterConnect.ts.
    const next = afterConnectPath(location.pathname, defaultConfig.landingPageMarket);
    if (next) navigate(next);
  };

  // Creating the candidate is local. Only the review's confirm button can ask the wallet.
  function createTradingAccount() {
    if (!selectedWallet) {
      toast.error("Choose a funding account first");
      setStep("accounts");
      return;
    }

    setMnemonic(mnemonicGenerate());
    setStep("setup");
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
          {T.connectIntro}
        </p>
        {extensions.length === 0 && (
          <div className="text-sm text-muted bg-surface-2 border border-border rounded-xl p-4">
            No wallet extension detected. Install Talisman, SubWallet, Nova or Polkadot.js,
            then reload.
          </div>
        )}
        {busy && <p role="status" className="text-sm text-muted">{T.walletAsking}</p>}
        {walletProblem && <p role="alert" className="text-sm text-down">{walletProblem}</p>}
        {extensions.map((ext) => (
          <button
            key={ext.id}
            disabled={!ext.usable || busy}
            onClick={() => {
              if (ext.usable && !busy) void chooseExtension(ext);
            }}
            className="flex items-center gap-3 p-3.5 border border-border rounded-xl enabled:hover:border-accent enabled:hover:bg-surface-2 transition text-left disabled:opacity-50"
          >
            <div className="grid place-items-center w-9 h-9 rounded-lg bg-surface-2">
              <RiWallet3Line className="w-5 h-5 text-accent-2" />
            </div>
            <div className="flex-1">
              {/* The wallet's name, not its slug. Nobody installed
                  "metamask-polkadot-snap". */}
              <div className="font-semibold text-sm">{ext.title}</div>
              <div className="text-xs text-muted">
                {ext.usable ? "Detected" : ext.reason}
              </div>
            </div>
            {ext.usable && <span className="text-muted">›</span>}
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
                // Always the trading step, never straight into creation.
                // Creating is an on-chain extrinsic that costs a fee, and
                // firing it from a tap on an account in a list gives the user
                // no moment to decline. It used to do exactly that.
                setStep("trading");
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

  if (step === "trading") {
    /*
      A trading account has two halves in two places: the registration is on
      chain and readable by any browser, the private key is in the local keyring
      of whichever browser generated it.

      This screen used to list only local keys, so an account created in another
      browser was simply absent - a user who had made one saw an empty list and
      no explanation. The reverse case, an account the chain does not know
      about, looked identical to a working one.

      All three states are now shown, and only one of them is selectable.
    */
    const entries = classifyTradingAccounts({
      registered: proxiesAccounts,
      localPairs: localTradingAccounts as any,
    });
    const byAddress = new Map(
      (localTradingAccounts || []).map((t: any) => [t?.address, t])
    );

    return (
      <div className="flex flex-col gap-3">
        <BackBtn onClick={() => setStep("accounts")} label="Trading account" />
        <p className="text-sm text-muted -mt-1">
          Select a trading account or create a new one.
        </p>
        {entries.map((e) => {
          const pair = byAddress.get(e.address);
          const usable = e.state === "usable";
          return (
            <button
              key={e.address}
              disabled={!usable}
              onClick={() => {
                if (!usable || !pair) return;
                onSelectTradingAccount?.(pair);
                finish();
              }}
              className="flex items-center gap-3 p-3.5 border border-border rounded-xl enabled:hover:border-accent enabled:hover:bg-surface-2 transition text-left disabled:opacity-60"
            >
              <RiShieldKeyholeLine className="w-5 h-5 text-accent-2 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">
                  {e.name || "Trading account"}
                </div>
                <div className="text-xs text-muted mono">{trunc(e.address)}</div>
                {/* Says what to DO. An account listed as unusable with no
                    explanation reads as an account that has been lost. */}
                {e.note && <div className="text-xs text-muted mt-1">{e.note}</div>}
              </div>
            </button>
          );
        })}
        {entries.some((e) => e.state === "elsewhere") && (
          <button
            className="text-xs text-accent-2 font-semibold"
            onClick={() => setStep("advanced")}
          >
            Import a recovery phrase to use an account from another browser
          </button>
        )}
        <Button full onClick={createTradingAccount} disabled={busy}>
          {T.start}
        </Button>
      </div>
    );
  }

  if (step === "setup" && selectedWallet)
    return <SetupStep main={selectedWallet.address} proxy={getAddressFromMnemonic(mnemonic)}
      onBack={() => setStep("trading")} onConfirm={async (approval, resumeProxy) => {
        await onRegisterTradeAccount({ mnemonic: resumeProxy ? "" : mnemonic, name: "Trading account",
          password: "", selectedWallet, deviceApproval: approval, resumeProxy });
        if (resumeProxy) setMnemonic("");
        setStep("done");
      }} />;

  if (step === "done")
    return (
      <div className="flex flex-col items-center text-center py-4 gap-3">
        <div className="grid place-items-center w-14 h-14 rounded-full bg-up text-white text-2xl">
          <RiCheckLine />
        </div>
        <div className="font-bold text-lg">{T.done}</div>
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
            {C.startTrading}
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
      <p className="text-xs text-muted text-center">{C.backupFile}</p>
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
