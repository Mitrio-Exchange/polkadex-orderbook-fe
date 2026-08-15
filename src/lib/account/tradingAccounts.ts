/**
 * Which trading accounts can actually sign in THIS browser.
 *
 * WHY THIS IS NOT ONE LIST
 * A trading account has two halves that live in different places:
 *
 *   - the REGISTRATION, which is on chain (`register_proxy` links a trade
 *     address to a funding account, and any browser can read it)
 *   - the PRIVATE KEY, which is in the local keyring of the browser that
 *     generated it, and nowhere else
 *
 * The chain will happily tell every browser that a trading account exists. Only
 * one of them can sign with it. Reported from real use: a trading account
 * created in MM appeared in OFE, was selectable there, and then could not sign
 * an order - because the key had never left the first browser.
 *
 * That failure is silent and late. The user picks an account, places an order,
 * and discovers at signing time. It is the same shape as the cancel button that
 * looked enabled and did nothing.
 *
 * So the app must distinguish three states, and never merge them:
 *
 *   USABLE       registered on chain AND we hold the key here
 *   ELSEWHERE    registered on chain, key is in another browser or device
 *   UNREGISTERED we hold a key, but the chain has no proxy for it
 *
 * The third is not hypothetical: `useAddProxyAccount` submits the extrinsic and
 * only then stores the key, so a registration that fails after signing - or a
 * key restored from a backup whose registration was later removed - leaves one.
 * It looks identical to a working account in a list of local keys.
 *
 * Import-free: no keyring, no React.
 */

export type TradingAccountState = "usable" | "elsewhere" | "unregistered";

export type TradingAccountEntry = {
  address: string;
  name?: string;
  state: TradingAccountState;
  /** Shown to the user. Must say what to DO, not merely what is wrong. */
  note?: string;
};

export type LocalPair = { address?: string; meta?: { name?: string } } | null | undefined;

const nameOf = (p: LocalPair): string | undefined =>
  p?.meta?.name && String(p.meta.name).trim() ? String(p.meta.name) : undefined;

/**
 * @param registered trade addresses the chain has linked to the funding account
 * @param localPairs keyring pairs held in this browser
 */
export const classifyTradingAccounts = ({
  registered,
  localPairs,
}: {
  registered: (string | null | undefined)[] | null | undefined;
  localPairs: LocalPair[] | null | undefined;
}): TradingAccountEntry[] => {
  const chain = (registered ?? []).filter(
    (a): a is string => typeof a === "string" && a.trim().length > 0
  );
  const pairs = (localPairs ?? []).filter(
    (p): p is NonNullable<LocalPair> => !!p?.address
  );
  const localByAddress = new Map(pairs.map((p) => [p.address as string, p]));

  const entries: TradingAccountEntry[] = chain.map((address) => {
    const pair = localByAddress.get(address);
    if (pair) {
      return { address, name: nameOf(pair), state: "usable" };
    }
    return {
      address,
      state: "elsewhere",
      // Names the cause and the remedy. "Unavailable" would leave someone
      // wondering whether their account was lost.
      // Same correction as the signing gate: the exportable artifact is the
      // encrypted JSON, not a phrase most users no longer have.
      note: "Created in another browser. Export a backup file there and import it here.",
    };
  });

  // Local keys the chain does not know about. Listed rather than hidden: a key
  // that cannot trade is exactly the thing a user needs told, and silently
  // dropping it looks like the account vanished.
  for (const pair of pairs) {
    const address = pair.address as string;
    if (chain.includes(address)) continue;
    entries.push({
      address,
      name: nameOf(pair),
      state: "unregistered",
      note: "Not registered on chain yet. It cannot trade until it is.",
    });
  }

  return entries;
};

/** The ones a user may actually select. */
export const usableTradingAccounts = (
  entries: TradingAccountEntry[]
): TradingAccountEntry[] => entries.filter((e) => e.state === "usable");

/**
 * Whether a specific address can sign here.
 *
 * Used by the write paths, which must not rely on the UI having filtered the
 * list - a stale `selectedAddresses.tradeAddress` persists across sessions and
 * can name an account this browser has never held.
 */
export const canSignHere = (
  address: string | null | undefined,
  localPairs: LocalPair[] | null | undefined
): boolean =>
  !!address &&
  (localPairs ?? []).some((p) => p?.address === address);
