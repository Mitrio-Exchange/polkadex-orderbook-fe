import { FAUCET } from "@/copy/faucet";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type SelectHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { RiArrowDownLine, RiExternalLinkLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle } from "./_shared";
import { Card, Button, Input, Field, EmptyState } from "@/ui";
import { sameAddress } from "@/lib/account/sameAddress";
import { WALLET } from "@/lib/routes/wallet";
import { CHAIN } from "@/config/brand";
import {
  FAUCET_NETWORKS,
  DEFAULT_FAUCET_NETWORK,
  findFaucetNetwork,
  tokensFor,
  tokenLabel,
  isNativeToken,
  addressProblem,
  primaryAction,
  dripSummary,
  nativeTokenNote,
  remainingCopy,
  type FaucetNetwork,
  type FaucetToken,
} from "@/lib/faucet/faucet";
import {
  FaucetError,
  faucetEnabled,
  faucetRegister,
  faucetDrip,
  faucetDripSepolia,
} from "@/lib/faucet/api";

const NETWORK_STORAGE_KEY = "mm.faucet.network";
const ADDRESS_FIELD_ID = "faucet-wallet-address";
const ACTION_ID = "faucet-primary-action";
// Allow for the phone navigation, wrapped desktop header and keyboard outline.
const focusSpace = "scroll-mt-[5px] scroll-mb-[calc(40dvh+5px)] md:scroll-mb-[5px] md:scroll-mt-[min(40dvh,calc(6rem+5px))]";
const TOKEN_FIELD_ID = "faucet-token";

/**
 * Test tokens, which on testnet is the only way in.
 *
 * WHY THIS ROUTE EXISTS AT ALL. Nothing can be bought on a test chain, so
 * without a faucet a new tester has an account, a working exchange, and no way
 * to reach the second screen. E12-S5 sits in the blocking group for that
 * reason.
 *
 * WHAT IS DELIBERATELY NOT HERE. No wagmi, no EVM connector. OFE autofills the
 * Sepolia address from the connected EVM wallet, which is a real convenience -
 * but this app lazy-loads the entire wallet stack on the two routes that use it
 * (learnings 7.3a), and importing `useAccount` here would drag WalletConnect,
 * the Coinbase SDK and the injected connector onto a form whose only job is to
 * post an address to an HTTP endpoint. The Sepolia address is pasted instead.
 * The Polkadex address autofills, because the profile is already mounted.
 */
/** The faucet's reply is not trusted to name a link: only an https address is one. */
const httpsLink = (url: string): string | undefined => /^https:\/\//i.test(url) ? url : undefined;

export function Faucet() {
  if (!faucetEnabled()) return <FaucetUnavailable />;
  return (
    <Page className="max-w-lg !px-[16px] min-w-0 [overflow-wrap:anywhere]">
      <PageTitle
        title={FAUCET.title}
        subtitle={FAUCET.intro}
      />
      <FaucetForm />
    </Page>
  );
}

/**
 * What a build with no faucet says.
 *
 * NOT A 404, AND NOT A HIDDEN ROUTE. The link is shared in testing chats and a
 * broken link is worse than a missing one (learnings 5.2), so the URL keeps
 * working and explains itself. It also names the real route in - the bridge -
 * because "there is no faucet" on its own is a dead end, and an empty state
 * should offer the action that resolves it (learnings 5.3).
 */
function FaucetUnavailable() {
  return (
    <Page className="max-w-lg">
      <PageTitle title={FAUCET.title} />
      <EmptyState
        title={FAUCET.unavailable}
        desc={FAUCET.routes(CHAIN.name)}
        action={
          <Link to={WALLET.bridge}>
            <Button>{FAUCET.bridgeRoutes}</Button>
          </Link>
        }
      />
    </Page>
  );
}

type LastResult = {
  title: string;
  body: string;
  remaining: string | null;
  explorerUrl?: string;
};

const coinOption = (coin: FaucetToken) => `${tokenLabel(coin)} - ${coin.name}`;

// Let the wrapping value size the hit area. The native picker still owns
// the accessible value, keyboard interaction and touch menu.
function FaucetSelect({ current, disabled, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { current: string }) {
  return (
    <span className="test-coin-choice relative flex min-h-[46px] items-center justify-between gap-[8px] rounded-xl border border-muted bg-surface-2 px-[12px] py-3 text-sm font-semibold text-text focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current focus-within:shadow-[0_0_0_4px_var(--focus)]">
      <span aria-hidden="true" className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{current}</span>
      <span aria-hidden="true" className="test-coin-arrow mb-[4px] h-[8px] w-[8px] shrink-0 rotate-45 border-b-2 border-r-2 border-current"
        style={{ visibility: disabled ? "hidden" : "visible" }} />
      <select {...props} disabled={disabled}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer text-sm opacity-0 disabled:cursor-default [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]" />
    </span>
  );
}

// The single-line field owns the accessible value and editing. Repeat only
// a clipped destination, with the same outer whitespace removed as on send.
function DestinationReview({ address }: { address: string }) {
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const field = document.getElementById(ADDRESS_FIELD_ID);
    if (!field) return;
    const measure = () => setClipped(field.scrollWidth > field.clientWidth);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      measure();
      // Reflow can move the focused action off screen even when the value
      // stays clipped. Leave pointer users and manual scrolling alone.
      const action = document.activeElement;
      if (action?.id === ACTION_ID && action.matches(":focus-visible:not(:active)")) {
        action.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    });
    observer?.observe(field);
    const card = field.closest(".test-coin-fields");
    if (card) observer?.observe(card);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, [address]);

  if (!clipped) return null;
  return (
    <p aria-hidden="true" className="mb-3.5 text-sm">
      <span className="block text-xs font-semibold text-muted mb-1">{FAUCET.fullAddress}</span>
      <bdi data-full-address dir="ltr" className="block mono break-all whitespace-pre-wrap">{address.trim()}</bdi>
    </p>
  );
}

// A press can begin before keyboard submission or while the reply is pending.
// Keep the page still until every pointer has lifted and the click has run.
function useRequestReveal(ready: boolean) {
  const position = useRef<number | null>(null);
  const held = useRef(new Set<number>());
  useLayoutEffect(() => {
    const pointers = held.current;
    const reveal = () => {
      if (!ready || pointers.size) return;
      const start = position.current;
      position.current = null;
      if (start !== window.scrollY) return;
      const button = document.getElementById(ACTION_ID);
      if (!button || (document.activeElement !== button && document.activeElement !== document.body)) return;
      button.scrollIntoView?.({ block: "start", behavior: "instant" });
    };
    let frame = 0;
    const down = (event: PointerEvent) => pointers.add(event.pointerId);
    const release = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (ready && !pointers.size && position.current !== null) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(reveal);
      }
    };
    const reset = () => {
      pointers.clear();
      position.current = null;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("blur", reset);
    reveal();
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("blur", reset);
      cancelAnimationFrame(frame);
    };
  }, [ready]);
  return position;
}

function FaucetForm() {
  const { selectedAddresses } = useProfile();

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const [network, setNetwork] = useState<FaucetNetwork>(DEFAULT_FAUCET_NETWORK);
  const [token, setToken] = useState<FaucetToken | undefined>();
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<Exclude<keyof typeof FAUCET.outcome, "sent"> | null>(null);
  const [result, setResult] = useState<LastResult | null>(null);
  const requestPosition = useRequestReveal(!submitting && !!(result || problem));
  const stalePress = useRef(false);

  /*
   * Whether the address in the box is the USER'S, rather than one we filled in.
   *
   * OFE shipped this field without the flag and then with only half of it, and
   * both halves are load-bearing. Refilling only on [network, address] change
   * meant anything that blanked the field left it blank forever, with no route
   * back short of a reload - the reported bug was "once the box resets it never
   * repopulates". Refilling unconditionally on empty makes the field impossible
   * to CLEAR, because deleting the last character snaps the old value back.
   *
   * So: refill whenever it is empty and the user has not taken it over.
   */
  const [addressEdited, setAddressEdited] = useState(false);

  const tokens = useMemo(() => tokensFor(network.id), [network.id]);

  // Only the Polkadex side can be autofilled - see the note on Faucet above.
  const connectedAddress =
    network.id === "polkadex" ? selectedAddresses?.mainAddress : undefined;

  useEffect(() => {
    if (submitting || addressEdited || !connectedAddress) return;
    if (address !== connectedAddress) setAddress(connectedAddress);
  }, [submitting, addressEdited, connectedAddress, address]);

  // Restore the last network once, after mount. Storage is user-controlled, so
  // the value goes through findFaucetNetwork rather than being trusted.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const stored = findFaucetNetwork(localStorage.getItem(NETWORK_STORAGE_KEY));
      if (stored && stored.id !== network.id) selectNetwork(stored);
    } catch {
      // Storage can throw in a locked-down browser. A remembered dropdown is
      // not worth failing the page for.
    }
    // Mount only: re-running would stamp the stored value over a fresh choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectNetwork = (next: FaucetNetwork) => {
    setNetwork(next);
    try {
      localStorage.setItem(NETWORK_STORAGE_KEY, next.id);
    } catch {
      // See above.
    }
    // A Polkadex address is meaningless on Sepolia and the reverse, so an
    // address typed for the old network must not survive the switch. Handing
    // control back to the autofill effect is what refills it, or leaves it
    // empty when there is nothing to fill it with.
    setToken(undefined);
    setAddress("");
    setAddressEdited(false);
    setResult(null);
  };

  useEffect(() => {
    setProblem(null);
    setResult(null);
  }, [network.id, token, address]);

  const networkHintId = useId();
  const walletHintId = useId();
  const addressErrorId = useId();
  const problemId = useId();
  const showWalletHint = !!connectedAddress && !addressEdited;
  const addressError = addressProblem(network.id, address);
  const showError = !!address.trim() && !!addressError;
  const description = [showWalletHint && walletHintId, showError && addressErrorId].filter(Boolean).join(" ");
  const action = primaryAction({ token, address, addressError, submitting });

  const request = async () => {
    if (!token || submitting) return;
    const trimmed = address.trim();
    let registering = network.id === "polkadex";
    // Invalidate any pointer still down when Enter starts a request.
    stalePress.current = true;
    requestPosition.current = window.scrollY;
    setSubmitting(true);
    setProblem(null);
    setResult(null);
    try {
      if (network.id === "polkadex") {
        // Register first. It is idempotent, and the drip refuses an address the
        // service has never seen.
        const registration = await faucetRegister(trimmed);
        if (!mounted.current) return;
        if (registration.address !== undefined && !sameAddress(trimmed, registration.address)) {
          setProblem("registration");
          return;
        }
        registering = false;
        const drip = await faucetDrip(trimmed, token.wire);
        if (!mounted.current) return;
        const summary = dripSummary({ amount: drip.amount, token, network: network.id });
        setResult({ ...summary, remaining: remainingCopy(drip) });
        toast.success(summary.title, { description: summary.body });
      } else {
        const drip = await faucetDripSepolia(trimmed, token.wire);
        if (!mounted.current) return;
        const summary = dripSummary({ amount: drip.amount, token, network: network.id });
        setResult({
          ...summary,
          remaining: null,
          explorerUrl: httpsLink(drip.explorerUrl),
        });
        toast.success(summary.title, { description: summary.body });
      }
    } catch (error) {
      if (!mounted.current) return;
      // A lost reply after a drip may mean the coins were already sent.
      const status = error instanceof FaucetError ? error.status : undefined;
      // FaucetError on a 2xx response means the service explicitly returned success: false.
      const refused = status === 400 || status === 422 ||
        (status !== undefined && status >= 200 && status < 300);
      const reason = status === 429 ? "limit"
        : registering ? "registration"
        : refused ? "refused"
        : "unknown";
      setProblem(reason);
      toast.error(FAUCET[reason]);
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  /**
   * Perform the step the button names.
   *
   * A native `<select>` cannot be opened programmatically - no browser exposes
   * it - so focusing and scrolling to it is the honest maximum here. That is
   * still performing the step rather than describing it: the control is under
   * the cursor and one keystroke from open, which is what the user was going to
   * do next anyway.
   */
  const perform = () => {
    const id = action.kind === "open-token" ? TOKEN_FIELD_ID : ADDRESS_FIELD_ID;
    const el = document.getElementById(id);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: "instant" });
  };

  return (
    <div className="flex flex-col gap-4 [container-type:inline-size]">
      <Card className="test-coin-fields p-[16px]">
        <Field label={FAUCET.network}>
          <FaucetSelect
            current={network.name}
            disabled={submitting}
            aria-describedby={networkHintId}
            value={network.id}
            onChange={(e) => {
              const next = findFaucetNetwork(e.target.value);
              if (next) selectNetwork(next);
            }}
          >
            {FAUCET_NETWORKS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </FaucetSelect>
        </Field>

        <p id={networkHintId} className="text-xs text-muted -mt-1 mb-3.5">{network.purpose}</p>

        <Field label={FAUCET.coin}>
          <FaucetSelect
            current={token ? coinOption(token) : FAUCET.chooseCoin}
            disabled={submitting}
            id={TOKEN_FIELD_ID}
            value={token?.wire ?? ""}
            onChange={(e) =>
              setToken(tokens.find((t) => t.wire === e.target.value))
            }
          >
            {/* An explicit empty option, so the control opens saying what it
                wants rather than pre-selecting a token the user did not pick.
                A financial form that chooses for you is how someone requests
                the wrong asset and does not notice. */}
            <option value="">{FAUCET.chooseCoin}</option>
            {tokens.map((t) => (
              <option key={t.wire} value={t.wire}>
                {coinOption(t)}
              </option>
            ))}
          </FaucetSelect>
        </Field>

        {/* Learnings 5.11, said BEFORE the request rather than at a disabled
            button two screens later. */}
        {isNativeToken(token) && (
          <p className="text-xs text-muted -mt-1 mb-3.5 leading-relaxed">
            {nativeTokenNote()}
          </p>
        )}

        <Field label={FAUCET.address(network.name)}>
          <Input
            className={`${focusSpace} !px-[12px] min-w-0 text-ellipsis focus:text-clip`}
            disabled={submitting}
            id={ADDRESS_FIELD_ID}
            aria-invalid={showError || undefined}
            aria-describedby={description || undefined}
            value={address}
            autoComplete="off"
            spellCheck={false}
            placeholder={
              network.id === "sepolia"
                ? "0x0000000000000000000000000000000000000000"
                : "5..."
            }
            onChange={(e) => {
              setAddressEdited(true);
              setAddress(e.target.value);
            }}
          />
        </Field>

        {!addressError && <DestinationReview address={address} />}
        {showWalletHint && <p id={walletHintId} className="text-xs text-muted">{FAUCET.walletHint}</p>}
        {/* Shown only once there is something in the box. Validating an empty
            field while someone is still typing reads as though the form is
            broken (learnings 2.1). */}
        {showError && (
          <p id={addressErrorId} className="text-xs text-failure">{addressError}</p>
        )}
      </Card>

      <Button
        id={ACTION_ID}
        full
        size="lg"
        className={`${focusSpace} !px-[12px] flex-wrap min-h-[44px]`}
        type="button"
        disabled={!submitting && action.kind === "blocked"}
        aria-busy={submitting || undefined}
        aria-disabled={submitting || undefined}
        aria-describedby={problem ? problemId : undefined}
        onPointerDown={() => { stalePress.current = submitting; }}
        onKeyDown={event => {
          if ((submitting || event.repeat) && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        }}
        onClick={event => {
          // A click can arrive after the press that started it, even across a reply.
          if (submitting || (event.detail > 0 && stalePress.current)) return;
          if (action.kind === "submit") void request();
          else perform();
        }}
      >
        {submitting && <span aria-hidden="true" className="spinner !w-4 !h-4" />}
        {action.label}
      </Button>

      {(problem || result) && (
        <div className="test-coin-outcome hidden text-xs font-semibold" aria-hidden="true">
          {FAUCET.outcome[problem ?? "sent"]}
          <RiArrowDownLine className="w-5 h-5 shrink-0" />
        </div>
      )}
      {problem && <p id={problemId} role="alert" className="text-sm text-failure">{FAUCET[problem]}</p>}
      <div role="status" className={result ? undefined : "sr-only"}>
        {submitting && action.label}
        {result && (
          <Card className="p-[16px] flex flex-col gap-2">
            <div className="font-semibold text-sm">{result.title}</div>
            <p className="text-sm text-muted">{result.body}</p>
            {result.remaining && (
              <p className="text-xs text-muted">{result.remaining}</p>
            )}
            {result.explorerUrl && (
              <a
                href={result.explorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="min-h-[44px] min-w-[44px] text-xs text-text underline trade-focus inline-flex items-center gap-1 self-start"
              >
                {FAUCET.details}
                <RiExternalLinkLine className="w-3.5 h-3.5" />
              </a>
            )}
            {/* The next step, named. A success screen that stops at "sent" leaves
                the user to work out that funding and trading are two balances -
                which section 6 of the learnings calls the hardest thing here to
                explain. */}
            {network.id === "polkadex" && (
              <Link to={WALLET.transfer} className="inline-flex items-center min-h-[44px] min-w-[44px] text-xs text-text underline trade-focus self-start">
                {FAUCET.addToTrade}
              </Link>
            )}
            {network.id === "sepolia" && (
              <Link to={WALLET.bridge} className="inline-flex items-center min-h-[44px] min-w-[44px] text-xs text-text underline trade-focus self-start">
                {FAUCET.bridgeTo(CHAIN.name)}
              </Link>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
