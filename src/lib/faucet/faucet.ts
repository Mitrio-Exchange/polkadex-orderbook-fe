import { CHAIN } from "@/config/brand";
import { displaySymbol } from "@/lib/chain/displaySymbol";

/**
 * The faucet's decisions, separated from its screen.
 *
 * WHAT THE FAUCET IS FOR. Testnet has no way to buy anything, so without this
 * there is no route from "I have an account" to "I have something to trade".
 * It is the first screen a new tester reaches and the one that decides whether
 * they reach a second.
 *
 * WHY THE LOGIC IS HERE RATHER THAN IN THE COMPONENT. Everything below is a
 * decision with a right answer - which token ids go on the wire, what the
 * button should say next, whether an address is usable, what an unknown thrown
 * value means. Those are testable; JSX is not. Learnings 10.1.
 *
 * Imports only config, in the same way `lib/wallet/capacity.ts` does.
 */

/* ------------------------------------------------------------------ */
/* Networks and tokens                                                 */
/* ------------------------------------------------------------------ */

export type FaucetNetworkId = "polkadex" | "sepolia";

export type FaucetNetwork = {
  id: FaucetNetworkId;
  /** What the user reads. */
  name: string;
  /** One line saying what arriving here actually lets them do. */
  purpose: string;
};

/**
 * Two networks, because funds arrive on this product by two different routes
 * and a tester needs both.
 *
 * The Sepolia drip is not a detour. The bridge moves Sepolia test tokens to the
 * funding account, so without Sepolia tokens the bridge cannot be exercised at
 * all, and the bridge is the only path a mainnet user will ever have.
 */
export const FAUCET_NETWORKS: readonly FaucetNetwork[] = [
  {
    id: "polkadex",
    name: `${CHAIN.name} Testnet`,
    purpose: "Lands in your funding account, ready to transfer to your trading balance.",
  },
  {
    id: "sepolia",
    name: "Sepolia (Ethereum testnet)",
    purpose: "Lands in your Ethereum wallet, so you can practise a bridge transfer.",
  },
] as const;

export const DEFAULT_FAUCET_NETWORK = FAUCET_NETWORKS[0];

export const findFaucetNetwork = (
  id: string | null | undefined
): FaucetNetwork | undefined => FAUCET_NETWORKS.find((n) => n.id === id);

export type FaucetToken = {
  /**
   * THE WIRE VALUE. This is what `/api/drip` receives, and it is the engine's
   * id, not the symbol we print.
   *
   * Learnings 1.9: the native token is displayed as `CHAIN.nativeSymbol` and
   * transmitted as `CHAIN.nativeAssetId`, and the mapping has no inverse on
   * purpose. So the wire value is stored and the label is DERIVED from it, one
   * way. Storing the label and mapping back at submit time is the shape that
   * eventually sends "AKSUM" to a service that has never heard of it.
   */
  wire: string;
  /** Full name, for the dropdown row under the symbol. */
  name: string;
};

/**
 * Tokens the Polkadex-side faucet drips.
 *
 * Copied from OFE's list rather than derived from the market list: these are
 * what the faucet SERVICE is funded to send, which is a different set from what
 * the exchange happens to list, and deriving one from the other would silently
 * offer tokens that always fail.
 */
const POLKADEX_TOKENS: readonly FaucetToken[] = [
  { wire: CHAIN.nativeAssetId, name: CHAIN.name },
  { wire: "WETH", name: "Wrapped Ethereum" },
  { wire: "USDC", name: "USD Coin" },
  { wire: "USDT", name: "Tether USD" },
  { wire: "WBTC", name: "Wrapped Bitcoin" },
  { wire: "LINK", name: "ChainLink Token" },
  { wire: "UNI", name: "Uniswap" },
  { wire: "AAVE", name: "Aave Token" },
  { wire: "WSTETH", name: "Wrapped Liquid Staked ETH 2.0" },
] as const;

/** No native token here: Sepolia ETH comes from a public Ethereum faucet. */
const SEPOLIA_TOKENS: readonly FaucetToken[] = [
  { wire: "USDC", name: "USD Coin" },
  { wire: "USDT", name: "Tether USD" },
  { wire: "WBTC", name: "Wrapped Bitcoin" },
  { wire: "LINK", name: "ChainLink Token" },
  { wire: "UNI", name: "Uniswap" },
  { wire: "AAVE", name: "Aave Token" },
  { wire: "WSTETH", name: "Wrapped Liquid Staked ETH 2.0" },
] as const;

export const tokensFor = (network: FaucetNetworkId): readonly FaucetToken[] =>
  network === "sepolia" ? SEPOLIA_TOKENS : POLKADEX_TOKENS;

/** The label for a token, derived from its wire id. Never stored. */
export const tokenLabel = (token: FaucetToken): string => displaySymbol(token.wire);

/** True when this token is the one the chain charges fees in. */
export const isNativeToken = (token: FaucetToken | undefined): boolean =>
  !!token && token.wire.toUpperCase() === CHAIN.nativeAssetId.toUpperCase();

/* ------------------------------------------------------------------ */
/* Address validation                                                  */
/* ------------------------------------------------------------------ */

const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

/**
 * Minimum plausible SS58 length.
 *
 * Deliberately a length check rather than a decode. A real SS58 validation
 * needs the polkadot util-crypto, which is a large import for a form field, and
 * the faucet service validates properly anyway - so the only job here is to
 * catch the obvious paste error before a round trip. Being lenient is the right
 * failure direction: rejecting a valid address the service would have accepted
 * is worse than a request that comes back with a clear error.
 */
const MIN_SS58_LENGTH = 30;

/**
 * What is wrong with this address, or null if nothing obvious is.
 *
 * Learnings 1.3: the message has to describe the problem the user actually has.
 * An Ethereum address typed into the Polkadex field is a WRONG KIND of thing,
 * not a malformed one, and saying "enter a valid wallet address" sends someone
 * to check the characters of an address that is perfectly valid elsewhere.
 */
export const addressProblem = (
  network: FaucetNetworkId,
  address: string | null | undefined
): string | null => {
  const value = (address ?? "").trim();
  if (!value) return "Wallet address is required";

  if (network === "sepolia") {
    if (EVM_ADDRESS.test(value)) return null;
    // Name the specific confusion rather than a generic refusal.
    if (value.length >= MIN_SS58_LENGTH && !value.startsWith("0x")) {
      return `That looks like a ${CHAIN.name} address. Sepolia addresses start with 0x.`;
    }
    return "Enter a valid Ethereum address (0x followed by 40 characters)";
  }

  if (EVM_ADDRESS.test(value)) {
    return `That is an Ethereum address. Switch the network to Sepolia, or paste your ${CHAIN.name} address.`;
  }
  if (value.length < MIN_SS58_LENGTH) {
    return `Enter a valid ${CHAIN.name} address`;
  }
  return null;
};

/* ------------------------------------------------------------------ */
/* The primary button                                                  */
/* ------------------------------------------------------------------ */

/**
 * What the one button at the bottom should say and do.
 *
 * LEARNINGS 5.8, ROW TWO, WHICH IS THE ROW EVERYONE GETS WRONG. A control that
 * is blocked on a prior step is shown ENABLED and PERFORMS that step. OFE's
 * faucet shipped the first half only: the label advanced through "Select a
 * token" while the button stayed grey, so it named a requirement and left the
 * user to find the control that satisfies it. Beside the bridge, whose
 * equivalent step is a live button, it read as broken.
 *
 * `blocked` is therefore reserved for the two cases where there is genuinely
 * nothing to perform: a value the user typed is wrong, and a request already in
 * flight.
 */
export type FaucetAction =
  | { label: string; kind: "open-token" }
  | { label: string; kind: "focus-address" }
  | { label: string; kind: "submit" }
  | { label: string; kind: "blocked" };

export const primaryAction = (state: {
  token: FaucetToken | undefined;
  address: string;
  addressError: string | null;
  submitting: boolean;
}): FaucetAction => {
  // Order matters: ask for the thing only the user can supply, in the order the
  // form reads top to bottom, so the button never points backwards up the page.
  if (!state.token) return { label: "Select a token", kind: "open-token" };
  if (!state.address.trim())
    return { label: "Enter a wallet address", kind: "focus-address" };
  if (state.addressError) return { label: state.addressError, kind: "blocked" };
  if (state.submitting) return { label: "Requesting...", kind: "blocked" };
  return { label: "Request tokens", kind: "submit" };
};

/* ------------------------------------------------------------------ */
/* Reading what came back                                              */
/* ------------------------------------------------------------------ */

/**
 * A message from a thrown value of unknown shape.
 *
 * WHY THIS IS NOT `(e: Error) => e.message`. Learnings 8.0's companion finding:
 * the `: Error` annotation is a claim, not a check. `fetch` rejects with a
 * TypeError, an injected wallet throws `{ code, message }`, and a service can
 * reject with a bare string - so `.message` is undefined often enough that the
 * user gets "Something went wrong" while the real cause sits in the console.
 *
 * And it must not throw. This runs inside a catch block: throwing here replaces
 * a bad message with no message plus a second, unhandled failure. Every read is
 * guarded because a hostile getter is a real shape that has broken an extractor
 * in this codebase's history.
 */
export const faucetErrorMessage = (
  error: unknown,
  fallback = "The faucet did not respond. Please try again."
): string => {
  const usable = (v: unknown): string | null =>
    typeof v === "string" && v.trim() !== "" ? v.trim() : null;

  try {
    if (usable(error)) return usable(error) as string;
    if (error && typeof error === "object") {
      for (const field of ["message", "error", "reason", "detail"] as const) {
        const found = usable((error as Record<string, unknown>)[field]);
        if (found) return found;
      }
    }
  } catch {
    // A getter threw. Nothing here is worth a second failure.
  }
  return fallback;
};

export type DripSummary = {
  /** The headline. */
  title: string;
  /** The body. Never invents a number the service did not send. */
  body: string;
};

/**
 * What to tell the user after a successful drip.
 *
 * `amount` IS PASSED THROUGH VERBATIM, NEVER PARSED OR REFORMATTED. The service
 * returns it as a string and this app has no confirmed contract for whether it
 * carries a unit. Parsing it to compare against the existential deposit was the
 * tempting version, and it would state a conclusion about someone's balance
 * derived from a format nobody here has verified. Learnings 1.4: say what is
 * known.
 *
 * The existential-deposit note is therefore phrased as a fact about the CHAIN,
 * which is verified, rather than a claim about THIS drip, which is not.
 */
export const dripSummary = (args: {
  amount: string | null | undefined;
  token: FaucetToken;
  network: FaucetNetworkId;
}): DripSummary => {
  const label = tokenLabel(args.token);
  const amount = (args.amount ?? "").trim();

  // Learnings 1.4 again: three states, not two. An empty amount means the
  // service did not say, which is different from zero, and printing "0 AKSUM
  // sent" would be a claim about money.
  if (!amount) {
    return {
      title: titleFor(args.network),
      body: `Your ${label} is on its way. The service did not report an amount.`,
    };
  }

  // The service may or may not include the unit in `amount` - OFE prints it
  // bare for one endpoint and appends the ticker for the other, which is only
  // consistent if the two differ. Appending unconditionally risks "1 PDEX
  // AKSUM"; appending never risks a bare number. So check.
  const alreadyHasUnit = amount.toUpperCase().includes(label.toUpperCase());

  return {
    title: titleFor(args.network),
    body: `${amount}${alreadyHasUnit ? "" : ` ${label}`} is on its way to your wallet.`,
  };
};

const titleFor = (network: FaucetNetworkId): string =>
  network === "sepolia" ? "Sent to Sepolia" : "Tokens sent";

/**
 * The existential deposit, for copy only.
 *
 * Duplicated from `lib/wallet/capacity.ts` rather than imported, because that
 * module pulls the whole transfer-capacity calculation in behind it and this is
 * one number in one sentence. The number is a chain constant; a test pins this
 * copy to `EXISTENTIAL_PDEX` so the two cannot drift apart silently.
 */
export const EXISTENTIAL_NOTE_AMOUNT = 1;

/**
 * The standing note under the native token.
 *
 * LEARNINGS 5.11, WHICH COST A TESTER THEIR FIRST SESSION. The chain requires
 * an account to hold an existential deposit, and charges fees in the native
 * token on top. A new user whose entire balance is one faucet drip of exactly
 * the existential amount can move NOTHING, and the screen that told them so
 * blamed the fee - which was not the binding constraint and was not even large.
 *
 * So the faucet says this BEFORE the request, at the moment the native token is
 * chosen, rather than leaving it to be discovered at a disabled button two
 * screens later. If one drip is not enough, requesting again is the remedy and
 * saying so is the whole point of the note.
 */
export const nativeTokenNote = (): string =>
  `${CHAIN.nativeSymbol} pays network fees, and your funding account must keep ` +
  `${EXISTENTIAL_NOTE_AMOUNT} ${CHAIN.nativeSymbol} to stay open. A balance of exactly ` +
  `${EXISTENTIAL_NOTE_AMOUNT} cannot pay for anything, so request more than once if a ` +
  `transfer still says you have too little.`;

/**
 * How much of today's allowance is left.
 *
 * Learnings 1.5: zero and unknown are different, and collapsing them is how a
 * financial UI lies. A service that did not report `remainingToday` has not
 * said the user is out of tokens, so this returns null and the caller shows
 * nothing rather than "0 remaining today".
 */
export const remainingCopy = (result: {
  remainingToday?: number | null;
  dailyLimit?: number | null;
}): string | null => {
  const remaining = result.remainingToday;
  if (typeof remaining !== "number" || !Number.isFinite(remaining)) return null;

  const limit =
    typeof result.dailyLimit === "number" && Number.isFinite(result.dailyLimit)
      ? result.dailyLimit
      : null;

  if (remaining <= 0) {
    return limit
      ? `That is your daily limit of ${limit}. More tomorrow.`
      : "That is your daily limit. More tomorrow.";
  }
  const requests = remaining === 1 ? "request" : "requests";
  return limit
    ? `${remaining} more ${requests} today, out of ${limit}.`
    : `${remaining} more ${requests} today.`;
};
