/**
 * "Remove" is two operations with different blast radii, and they must never
 * share a button.
 *
 * FROM THIS DEVICE - `wallet.remove(address)`
 *   Deletes the key from this browser. The account stays registered on chain
 *   and keeps working in any other browser that holds the key. Recoverable here
 *   only from a backup file. Costs nothing, signs nothing.
 *
 * FROM THE EXCHANGE - the settlement pallet's `remove_proxy`
 *   An on-chain extrinsic. The account can no longer sign for the funding
 *   account ANYWHERE, in any browser, forever. Frees one of the three proxy
 *   slots, and the deposit held for it. Costs a transaction fee in the chain's
 *   native token.
 *
 * A user who clicks "Remove" meaning the first and gets the second has lost the
 * account everywhere, permanently, having been offered no reason to think that
 * was on the table. So the two are separately labelled, separately confirmed,
 * and the on-chain one names its consequence before it happens.
 *
 * THE SLOT LIMIT IS REAL AND IT IS THREE.
 * `ProxyLimit` in `primitives/polkadex/src/lib.rs` returns 3. Read from source
 * 2026-08-15 rather than assumed - the figure had been folklore until then. The
 * venue's runtime sets the settlement pallet's `MaxProxies` to 3 as well
 * (`runtime/src/lib.rs`, read 2026-10-19).
 *
 * Import-free.
 */

export type RemovalKind = "device" | "chain";

/** Trading accounts one funding account may have registered at once. */
export const PROXY_LIMIT = 3;

export type SlotState = {
  used: number;
  total: number;
  remaining: number;
  full: boolean;
};

export const proxySlots = (registeredCount: number): SlotState => {
  const used = Number.isFinite(registeredCount)
    ? Math.max(0, Math.trunc(registeredCount))
    : 0;
  // Clamped: the chain is the authority, and a count above the limit means our
  // view is stale rather than that the user has four slots.
  const remaining = Math.max(0, PROXY_LIMIT - used);
  return { used, total: PROXY_LIMIT, remaining, full: remaining === 0 };
};

/**
 * Why the create button is unavailable, or null when it is fine.
 *
 * Names the way out. "Limit reached" alone leaves someone stuck, because the
 * remedy - removing one from the exchange, not from the device - is exactly the
 * distinction this module exists to protect.
 */
export const slotLimitMessage = (slots: SlotState): string | null =>
  slots.full
    ? `You have ${slots.used} of ${slots.total} trading accounts, which is the limit. Remove one from the exchange to free a slot.`
    : null;

export type RemovalDescription = {
  label: string;
  /** What will be true afterwards. Stated before, not after. */
  consequence: string;
  /** Can the user undo this without help? */
  recoverable: boolean;
  /** Does it need a signature and a fee? */
  onChain: boolean;
};

export const describeRemoval = (
  kind: RemovalKind,
  { hasBackup }: { hasBackup: boolean }
): RemovalDescription => {
  if (kind === "device") {
    return {
      label: "Remove from this browser",
      consequence: hasBackup
        ? "The key is deleted here. The account keeps working in other browsers, and you can restore it here from your backup file."
        : "The key is deleted here and there is no backup. You will not be able to trade or cancel orders from this account in this browser again. It keeps working in any other browser that holds the key.",
      // Honest rather than reassuring: without a backup this is not recoverable
      // from here, and saying otherwise is the expensive kind of wrong.
      recoverable: hasBackup,
      onChain: false,
    };
  }

  return {
    label: "Remove from the exchange",
    consequence:
      "This account can no longer sign orders for your funding account, in any browser, permanently. It frees one of your three trading-account slots. Costs a network fee in PDEX.",
    recoverable: false,
    onChain: true,
  };
};

/**
 * Should the app insist on a typed confirmation?
 *
 * Only for the ones a person cannot undo. Asking for a typed word before every
 * removal trains people to type it without reading, which is worse than not
 * asking - the friction has to mean something.
 */
export const needsTypedConfirmation = (d: RemovalDescription): boolean =>
  !d.recoverable;

/**
 * Removing the account currently in use also disconnects the trading session.
 *
 * Worth saying up front. A user who removes an unrelated account and finds
 * themselves logged out will assume something broke.
 */
export const alsoEndsSession = (
  address: string,
  selectedTradeAddress: string | null | undefined
): boolean => !!address && address === selectedTradeAddress;
