// Local key deletion and chain access removal are separate actions. A chain
// request takes effect after inclusion and engine catch-up; the key can later
// be registered again. Slot capacity comes from that chain's runtime.
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";

export type RemovalKind = "device" | "chain";

export type SlotState = {
  used: number;
  total: number;
  remaining: number;
  full: boolean;
};

export const proxySlots = (used: number, total: number): SlotState => {
  if (!Number.isSafeInteger(used) || used < 0 || !Number.isSafeInteger(total) || total < 0) {
    throw new Error("Key counts and the runtime slot limit must be known.");
  }
  const remaining = Math.max(0, total - used);
  return { used, total, remaining, full: remaining === 0 };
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
    ? T.full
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
      label: T.removeHere,
      consequence: hasBackup
        ? T.localWithBackup
        : T.removeLocal,
      // Honest rather than reassuring: without a backup this is not recoverable
      // from here, and saying otherwise is the expensive kind of wrong.
      recoverable: hasBackup,
      onChain: false,
    };
  }

  return {
    label: T.removeExchange,
    consequence: T.removeChain,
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
