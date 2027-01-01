import { type FocusEvent, type PointerEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { mnemonicGenerate } from "@polkadot/util-crypto";
import { useExtensions, useExtensionAccounts } from "@aksumite/react-providers";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { canEnableWallet, listExtensions } from "@/lib/connect/extensionList";
import { venueConfig, venueNative } from "@/config/venue";
import { getAddressFromMnemonic } from "@orderbook/core/helpers";
import { estimateDeviceSetup, refreshDeviceSetupFacts, useDeviceSetup } from "@orderbook/core/hooks/useDeviceSetup";
import type { DeviceApproval, DeviceSetupFacts } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { KeyLock } from "@/components/account/KeyLock";
import { WALLET_DOWNLOADS, WALLET_NAMES } from "@/config/walletDownloads";
import { CONNECT_WALLET as C } from "@/copy/connectWallet";
import { afterConnectPath, originMarket } from "@/lib/connect/afterConnect";
import { setupEntry } from "@/lib/connect/setupEntry";
import { sameAddress } from "@/lib/account/sameAddress";
import { getCurrentMarket } from "@orderbook/core/helpers/getCurrentMarket";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { WalletMarketLink } from "./WalletMarketLink";
import { DeviceSetup, savedQuote } from "./DeviceSetup";
import { SaveBackup } from "./SaveBackup";
import { ImportKey } from "./ImportKey";
import { classifyTradingAccounts } from "@/lib/account/tradingAccounts";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useLocation, useNavigate } from "react-router-dom";
import { defaultConfig } from "@orderbook/core/config";
import {
  RiWallet3Line,
  RiShieldKeyholeLine,
  RiArrowLeftLine,
  RiCheckLine,
} from "@remixicon/react";
import { toast } from "sonner";

import { Modal, Button, Spinner, cn } from "@/ui";

type Step = "extensions" | "accounts" | "deciding" | "trading" | "setup" | "done" | "advanced";

// Keep the name intact for selection and assistive technology. If it
// cannot fit on one line, prefer the start of a word or suffix.
function extensionName(title: string) {
  const split = title.search(/[a-z][A-Z.]/) + 1;
  if (!split) return title;
  return <>{title.slice(0, split)}<wbr style={{ display: "inline" }} />{title.slice(split)}</>;
}

function WalletDownload({ wallet }: { wallet: keyof typeof WALLET_DOWNLOADS }) {
  return (
    <a className="block content-center min-h-[44px] scroll-my-[8px] text-text underline trade-focus"
      href={WALLET_DOWNLOADS[wallet]} target="_blank" rel="noopener noreferrer">
      {extensionName(WALLET_NAMES[wallet])}
    </a>
  );
}

const injectedWallets = () => (window as Window & { injectedWeb3?: Record<string, unknown> }).injectedWeb3;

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
      responsiveHeading
    >
      <ConnectFlow onClose={() => onToogleConnectExtension(false)} />
    </Modal>
  );
}

function SetupStep({ main, proxy, from, onBack, onConfirm }: {
  main: string; proxy: string; from: string; onBack: () => void;
  onConfirm: (approval: DeviceApproval, resumeProxy?: string) => Promise<void>;
}) {
  const setup = useDeviceSetup(main);
  const [freshFacts, setFreshFacts] = useState<DeviceSetupFacts>();
  if (setup.isError || !venueNative) return <div className="flex flex-col gap-3">
    <p role="alert">{setup.error && typeof setup.error === "object" && "reason" in setup.error && setup.error.reason === "setup_unreadable"
      ? T.savedUnreadable : T.loadFailed}</p>
    <Button onClick={() => setup.refetch()}>{T.retry}</Button>
    <Button variant="secondary" onClick={onBack}>{T.back}</Button>
  </div>;
  if (!setup.data) return <div role="status"><Spinner />{T.loading}</div>;
  const { facts, markets, pending } = setup.data;
  if (pending && !savedQuote(markets, pending.approval)) {
    return <div><p role="alert">{T.pendingPair}</p><Button variant="secondary" onClick={onBack}>{T.back}</Button></div>;
  }
  // Decision D7: the device trades every market priced in the coin of the market the user came
  // from. A market not in the list leaves the coin unknown, and the review says so.
  const quote = getCurrentMarket(markets, from)?.quoteAsset?.id ?? null;
  return <DeviceSetup markets={markets} facts={freshFacts ?? facts} native={venueNative} quote={quote}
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
  const choiceId = useId();
  const [step, setStep] = useState<Step>("extensions");
  const [mnemonic, setMnemonic] = useState("");
  // The new key's address, kept for the backup offer once the phrase is gone (review 3.2 S3).
  const [newKey, setNewKey] = useState("");
  const [cameFrom, setCameFrom] = useState<Step>("trading");
  // The wallet account just chosen; the provider selects it on a later render.
  const [chosen, setChosen] = useState("");
  // Adding a key from its words waits for a chosen wallet, so its limits can be read (review of sprint 4).
  const [importNext, setImportNext] = useState(false);
  const [busy, setBusy] = useState(false);

  const { extensionsStatus, setExtensionStatus } = useExtensions();
  const [found, setFound] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const market = originMarket(location.pathname, "");
  // A provider poll can finish between keydown and keyup. Keep the active
  // check in place and remember which choices were usable when it started.
  const [checkInUse, setCheckInUse] = useState<Set<string> | null>(null);
  const readyBeforeCheck = useRef<Set<string> | null>(null);
  const readyIds = () => new Set(extensions.filter(ext => ext.usable).map(ext => ext.id));
  function holdCheck() {
    setCheckInUse(current => current ?? readyIds());
  }
  const checkEvents = {
    onFocus: holdCheck,
    onPointerDown: holdCheck,
    onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
      if (event.currentTarget !== document.activeElement) setCheckInUse(null);
    },
    onClick: recheckWallets,
  };
  function recheckWallets() {
    readyBeforeCheck.current = checkInUse ?? readyIds();
    setCheckInUse(null);
    setWalletProblem(null);
    const injected = injectedWallets();
    // Retain names while the provider catches up. Usability is always
    // determined from the current injected wallet, including on selection.
    const next: Record<string, string> = { ...found };
    for (const id of ["talisman", "subwallet-js", "polkadot-js"]) {
      if (canEnableWallet(injected?.[id])) {
        next[id] = extensionsStatus[id] ?? "installed";
        if (!extensionsStatus[id]) setExtensionStatus?.(id, "installed");
      }
    }
    setFound(next);
    setChecked(true);
  }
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
    onExportTradeAccount,
    proxiesSuccess,
  } = useConnectWalletProvider() as ReturnType<typeof useConnectWalletProvider> & { proxiesSuccess?: boolean };

  const extensions = listExtensions({ ...found, ...extensionsStatus }, injectedWallets(), window.walletExtension?.isNovaWallet === true)
    .filter((ext) => !mobile || ext.usable);

  const hasWallet = extensions.some(ext => ext.usable);
  const mixed = hasWallet && extensions.some(ext => !ext.usable);
  const showSetup = checkInUse ? checkInUse.size === 0 : !hasWallet;
  const showMixed = checkInUse ? checkInUse.size > 0 : mixed;

  const fundingAccounts = useMemo(
    () =>
      (extensionAccounts || []).filter(
        (a) => selectedExtension?.id && a.source === selectedExtension.id
      ),
    [extensionAccounts, selectedExtension]
  );

  const lastExtension = useRef("");
  const attempted = useRef<HTMLButtonElement | null>(null);
  const returnToSetup = useRef(false);
  const choices = useRef<HTMLDivElement>(null);
  const hasAccounts = fundingAccounts.length > 0;
  useEffect(() => {
    if (busy || !choices.current) return;
    if (step === "accounts") {
      const previous = attempted.current;
      attempted.current = null;
      focusChoice(previous?.isConnected ? previous :
        choices.current.querySelector<HTMLButtonElement>("[data-chosen-address]")
        ?? choices.current.querySelector<HTMLButtonElement>("[data-wallet-choice]")
        ?? choices.current.querySelector("button"));
    } else if (step === "trading") {
      const selector = returnToSetup.current ? "[data-setup-key]" : "[data-key-choice]:enabled";
      returnToSetup.current = false;
      focusChoice(choices.current.querySelector<HTMLButtonElement>(selector)
        ?? choices.current.querySelector("button"));
    } else if (step === "extensions" && lastExtension.current) {
      const buttons = choices.current.querySelectorAll<HTMLButtonElement>("[data-extension]");
      const previous = Array.from(buttons).find(button => button.dataset.extension === lastExtension.current && !button.disabled);
      focusChoice(previous ?? choices.current.querySelector<HTMLButtonElement>("button:enabled"));
    }
  }, [step, busy, hasAccounts, selectedExtension?.id, walletProblem]);

  // An explicit check can remove its own button. Focus a newly usable
  // wallet without asking it to share addresses until the user selects it.
  useEffect(() => {
    const previous = readyBeforeCheck.current;
    const list = choices.current;
    if (!previous || !list || step !== "extensions") return;
    readyBeforeCheck.current = null;
    const buttons = list.querySelectorAll<HTMLButtonElement>("[data-extension]:enabled");
    const added = Array.from(buttons).find(button => !previous.has(button.dataset.extension ?? ""));
    const retry = list.querySelector<HTMLButtonElement>("[data-wallet-check]");
    const target = added ?? retry ?? buttons[0];
    // A failed check can leave focus on the same button, without a new focus event.
    if (target === retry && retry === document.activeElement) holdCheck();
    target?.focus();
  }, [found, step]);

  // A wallet shares its accounts only once it has allowed this site, so choosing it asks it to,
  // on the user's tap; one it has allowed already is not asked again.
  async function chooseExtension(ext: { id: string; title: string }) {
    setCheckInUse(null);
    lastExtension.current = ext.id;
    setWalletProblem(null);
    if (!canEnableWallet(injectedWallets()?.[ext.id])) {
      recheckWallets();
      return;
    }
    setBusy(true);
    try {
      onSelectExtension?.({ id: ext.id, title: ext.title } as any);
      if (extensionsStatus[ext.id] !== "connected" && !(await connectExtensionAccounts(ext.id))) {
        setWalletProblem(T.walletRefused);
        return;
      }
      setStep("accounts");
    } catch {
      setWalletProblem(T.walletRefused);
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
  // Called straight after choosing the account too, before the provider's selectedWallet has
  // caught up, so it does not read it: the setup step waits for it instead.
  function createTradingAccount(from: Step) {
    setMnemonic(mnemonicGenerate());
    setCameFrom(from);
    setStep("setup");
  }

  // Stored only after its limits were shown, or their absence accepted (ImportKey, review 3.2 S6).
  async function importKey(phrase: string) {
    await onImportFromMnemonic({ main: selectedWallet?.address ?? "", mnemonic: phrase, name: S.importName, password: "" });
    toast.success(S.added);
    finish();
  }

  /*
    Never straight into creation: creating costs a fee or a sponsor's money, and
    firing it from a tap on an account in a list gives the user no moment to
    decline. It used to do exactly that. A first visit goes to the one review
    screen, which asks nothing until its button; the key chooser is kept for
    when there is a key to choose (story A3).
  */
  useEffect(() => {
    if (step !== "deciding") return;
    const entry = setupEntry({
      chosen,
      selected: selectedWallet?.address,
      known: proxiesSuccess === true,
      registered: proxiesAccounts,
      localPairs: localTradingAccounts as never,
    });
    if (entry === "wait") return;
    if (importNext) setStep("advanced");
    else if (entry === "review") createTradingAccount("accounts");
    else setStep("trading");
  }, [step, chosen, importNext, selectedWallet?.address, proxiesSuccess, proxiesAccounts, localTradingAccounts]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- render ---------- */
  if (step === "extensions")
    return (
      <div ref={choices} className="wallet-choices flex flex-col gap-3"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setCheckInUse(null);
        }}>
        <p className="text-sm text-muted -mt-1 mb-1">
          {T.connectIntro}
        </p>
        {showSetup && (
          <section className="wallet-setup text-sm bg-surface-2 border border-border rounded-xl p-[16px] flex flex-col gap-3">
            <h3 className="font-semibold">{C.getWallet}</h3>
            <ol className="list-decimal pl-5 space-y-2">
              <li>{C.installStep}</li>
              <li>{C.accountStep}</li>
              <li>{mobile ? C.mobileStep : C.returnStep}</li>
            </ol>
            <div className="flex flex-wrap gap-4">
              <WalletDownload wallet={mobile ? "nova" : "talisman"} />
              <WalletDownload wallet="subwallet" />
              {!mobile && <WalletDownload wallet="polkadotJs" />}
            </div>
            {mobile && <p>{C.mobileNote}</p>}
            {mobile && market && <WalletMarketLink key={market} market={market} />}
            <Button data-wallet-check className="min-h-[44px] px-[16px]" disabled={busy}
              {...checkEvents}>{C.recheck}</Button>
            {checked && !hasWallet && <p role="status">{C.notFound}</p>}
          </section>
        )}
        {showMixed && (
          <>
            <Button data-wallet-check className="min-h-[44px] px-[16px]" variant="secondary" disabled={busy}
              {...checkEvents}>
              {C.checkWallets}
            </Button>
            {checked && mixed && !busy && <p role="status" className="text-sm text-muted">{C.someMissing}</p>}
          </>
        )}
        {busy && <p role="status" className="text-sm text-muted">{T.walletAsking}</p>}
        {walletProblem && <p role="alert" className="text-sm text-failure">{walletProblem}</p>}
        {extensions.map((ext, index) => (
          <button
            key={ext.id}
            onFocus={showChoiceStart}
            aria-labelledby={`${choiceId}-wallet-${index}`}
            aria-describedby={`${choiceId}-wallet-detail-${index}`}
            data-extension={ext.id}
            onKeyDown={event => {
              // Enter may still be held when a check moves focus here.
              if (event.key === "Enter" && event.repeat) event.preventDefault();
            }}
            disabled={!ext.usable || busy}
            onClick={() => {
              if (ext.usable && !busy) void chooseExtension(ext);
            }}
            className="flex items-center min-h-[44px] min-w-0 gap-[10px] p-[12px] border border-border rounded-xl enabled:hover:border-accent enabled:hover:bg-surface-2 transition text-left trade-focus scroll-my-[8px] disabled:bg-surface-2 disabled:text-muted disabled:border-dashed"
          >
            <div aria-hidden="true" className="grid place-items-center w-[36px] h-[36px] shrink-0 rounded-lg bg-surface-2">
              <RiWallet3Line className="w-[20px] h-[20px] text-muted" />
            </div>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {/* The wallet's name, not its slug. Nobody installed
                  "metamask-polkadot-snap". */}
              <div id={`${choiceId}-wallet-${index}`} className="font-semibold text-sm">{extensionName(ext.title)}</div>
              <div id={`${choiceId}-wallet-detail-${index}`} className="text-xs text-muted">
                {ext.usable ? C.detected : ext.reason}
              </div>
            </div>
            {ext.usable && <span aria-hidden="true" className="text-muted">›</span>}
          </button>
        ))}
        {importNext ? <p className="text-xs text-muted mt-1">{S.importAfterWallet}</p> : <button
          className="min-h-[44px] text-xs text-text underline trade-focus font-semibold mt-1"
          onClick={() => setImportNext(true)}
        >
          {S.advanced}
        </button>}
      </div>
    );

  if (step === "accounts")
    return (
      <div key="accounts" ref={choices} className="flex flex-col gap-3">
        <BackBtn disabled={busy} onClick={() => { setWalletProblem(null); setStep("extensions"); }} label={C.backToWallets} />
        {fundingAccounts.length > 0 && <h2 className="font-semibold">{C.chooseAddress}</h2>}
        {walletProblem && <p role="alert" className="text-sm text-failure">{walletProblem}</p>}
        {!selectedExtension?.id && <p>{C.chooseWallet}</p>}
        {selectedExtension?.id && fundingAccounts.length === 0 && (
          <EmptyWalletAccounts key={selectedExtension.id} id={selectedExtension.id}
            connect={connectExtensionAccounts} onMissing={() => {
              recheckWallets();
              setStep("extensions");
            }} />
        )}
        {fundingAccounts.map((a, index) => (
          <button
            key={a.address}
            onFocus={showChoiceStart}
            aria-labelledby={`${choiceId}-address-${index}`}
            aria-describedby={`${choiceId}-address-detail-${index}`}
            data-wallet-choice
            data-chosen-address={a.address === chosen || undefined}
            disabled={busy}
            onClick={async event => {
              const button = event.currentTarget;
              setWalletProblem(null);
              setBusy(true);
              try {
                await onSelectWallet?.(a);
                // Decided in an effect once the provider has selected this
                // account: its key list is filtered by the selected wallet, so
                // this render's list is the previous wallet's (review of sprint 4).
                setChosen(a.address);
                setStep("deciding");
              } catch {
                attempted.current = button;
                setWalletProblem(C.selectionFailed);
              } finally {
                setBusy(false);
              }
            }}
            className="flex items-center min-h-[44px] min-w-0 gap-[10px] p-[12px] border border-border rounded-xl hover:border-accent hover:bg-surface-2 transition text-left trade-focus"
          >
            <div className="grid place-items-center w-[36px] h-[36px] shrink-0 rounded-full bg-muted" />
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <div id={`${choiceId}-address-${index}`} className="font-semibold text-sm">{typeof a.name === "string" && a.name.trim() ? a.name : C.walletAddress}</div>
              <div id={`${choiceId}-address-detail-${index}`} className="text-xs text-muted mono">{a.address}</div>
            </div>
            <span aria-hidden="true" className="text-muted">›</span>
          </button>
        ))}
      </div>
    );

  if (step === "deciding") return <div role="status"><Spinner />{T.loading}</div>;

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
      <div ref={choices} className="flex flex-col gap-3">
        <BackBtn onClick={() => setStep("accounts")} label={C.backToAddresses} />
        <p className="text-sm text-muted -mt-1">{S.chooseIntro}</p>
        {entries.map((e, index) => {
          const pair = byAddress.get(e.address);
          const usable = e.state === "usable";
          const id = `${choiceId}-key-${index}`;
          return (
            <button
              key={e.address}
              data-key-choice
              onFocus={showChoiceStart}
              aria-labelledby={id}
              aria-describedby={e.note ? `${id}-address ${id}-note` : `${id}-address`}
              disabled={!usable}
              onClick={() => {
                if (!usable || !pair) return;
                onSelectTradingAccount?.(pair);
                finish();
              }}
              className="flex items-center min-h-[44px] min-w-0 [overflow-wrap:anywhere] gap-3 p-3.5 border border-border rounded-xl enabled:hover:border-accent enabled:hover:bg-surface-2 transition text-left trade-focus disabled:opacity-60"
            >
              <RiShieldKeyholeLine className="w-5 h-5 text-muted shrink-0" />
              <div className="flex-1 min-w-0">
                <div id={id} className="font-semibold text-sm">
                  {e.name || S.deviceKey}
                </div>
                <div id={`${id}-address`} className="text-xs text-muted mono">{e.address}</div>
                {/* Says what to DO. An account listed as unusable with no
                    explanation reads as an account that has been lost. */}
                {e.note && <div id={`${id}-note`} className="text-xs text-muted mt-1">{e.note}</div>}
              </div>
            </button>
          );
        })}
        {entries.some((e) => e.state === "elsewhere") && (
          <button
            data-key-choice
            className="min-h-[44px] text-xs text-text underline trade-focus font-semibold"
            onClick={() => setStep("advanced")}
          >
            {C.restoreOtherKey}
          </button>
        )}
        <Button full data-setup-key className="min-h-[44px]" onClick={() => createTradingAccount("trading")} disabled={busy}>
          {T.start}
        </Button>
      </div>
    );
  }

  if (step === "setup" && !selectedWallet) return <div role="status"><Spinner />{T.loading}</div>;
  if (step === "setup" && selectedWallet)
    return <SetupStep main={selectedWallet.address} proxy={getAddressFromMnemonic(mnemonic)}
      from={originMarket(location.pathname, defaultConfig.landingPageMarket)}
      onBack={() => {
        returnToSetup.current = cameFrom === "trading";
        setStep(cameFrom);
      }} onConfirm={async (approval, resumeProxy) => {
        await onRegisterTradeAccount({ mnemonic: resumeProxy ? "" : mnemonic, name: S.deviceKey,
          password: "", selectedWallet, deviceApproval: approval, resumeProxy });
        // The phrase is never shown and not kept once the key is stored (review 3.2 S3).
        setNewKey(resumeProxy ?? getAddressFromMnemonic(mnemonic));
        setMnemonic("");
        setStep("done");
      }} />;

  if (step === "done") {
    const key = (localTradingAccounts || []).find((p: any) => sameAddress(p?.address, newKey));
    return (
      <div className="flex flex-col items-center text-center py-4 gap-3">
        <div className="grid place-items-center w-14 h-14 rounded-full bg-success text-white text-2xl">
          <RiCheckLine />
        </div>
        <div className="font-bold text-lg">{T.done}</div>
        <p className="text-sm text-muted">{S.lost}</p>
        <p className="text-sm text-muted">{S.fundsStay}</p>
        {newKey && <KeyLock address={newKey} />}
        <SaveBackup account={key} onExport={onExportTradeAccount as never} />
        <div className="flex gap-2 w-full mt-1">
          <Button full variant="secondary" onClick={onClose}>
            {S.later}
          </Button>
          <Button full onClick={finish}>
            {S.startTrading}
          </Button>
        </div>
      </div>
    );
  }

  /* advanced */
  return (
    <div className="flex flex-col gap-3">
      <BackBtn onClick={() => { setImportNext(false); setStep("accounts"); }} label={C.backToAddresses} />
      <ImportKey main={selectedWallet?.address ?? ""} onImport={importKey} />
    </div>
  );
}

// With large text the browser may center a tall button on its address,
// leaving the wallet name above the viewport. Do not move a pointer target.
function showChoiceStart({ currentTarget }: FocusEvent<HTMLButtonElement>) {
  if (!currentTarget.matches(":focus-visible")) return;
  const height = window.visualViewport?.height ?? window.innerHeight;
  if (currentTarget.offsetHeight > height) {
    currentTarget.scrollIntoView({ block: "start", inline: "nearest" });
  }
}

// The modal catches focus when a control disappears or becomes disabled.
// Preserve any other choice the user made while the wallet was responding.
function focusChoice(button?: HTMLButtonElement | null) {
  if (!button || button.disabled) return;
  const active = document.activeElement;
  if (active === document.body || active === button.closest('[role="dialog"]')) button.focus();
}

// Retry state belongs to this wallet's empty list. Leaving it discards an outstanding reply.
function EmptyWalletAccounts({ id, connect, onMissing }: {
  id: string;
  connect: (id: string) => Promise<boolean>;
  onMissing: () => void;
}) {
  const [status, setStatus] = useState<"idle" | "asking" | "checked" | "refused">("idle");

  const retryBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (status === "checked" || status === "refused") focusChoice(retryBox.current?.querySelector("button"));
  }, [status]);

  async function retry() {
    if (!canEnableWallet(injectedWallets()?.[id])) {
      onMissing();
      return;
    }
    setStatus("asking");
    try {
      const allowed = await connect(id);
      setStatus(allowed ? "checked" : "refused");
    } catch {
      setStatus("refused");
    }
  }

  return (
    <div ref={retryBox} className="flex flex-col gap-2 text-sm bg-surface-2 border border-border rounded-xl p-4">
      <p>{C.shareAccount}</p>
      <Button data-wallet-choice className="min-h-[44px] min-w-[44px]" variant="secondary" onClick={retry} disabled={status === "asking"}>{C.checkAccounts}</Button>
      {status === "asking" && <p role="status">{T.walletAsking}</p>}
      {status === "checked" && <p role="status">{C.noSharedAccounts}</p>}
      {status === "refused" && <p role="alert">{T.walletRefused}</p>}
    </div>
  );
}

function BackBtn({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className={cn("min-h-[44px] min-w-[44px] flex items-center gap-2 text-sm font-semibold")}>
      <RiArrowLeftLine className="w-4 h-4 text-muted" /> {label}
    </button>
  );
}
