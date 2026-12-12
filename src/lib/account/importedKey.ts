import { sameAccount } from "@/venue/codec";
import type { DeviceAccessSnapshot, DeviceScope } from "@orderbook/core/utils/orderbookService/venue/deviceAccess";

export class KeyWalletMismatch extends Error {}
export class KeyCheckUnavailable extends Error {}

/**
 * What the chain says an imported key may do, before the key is stored
 * (review 2026-11-18, 3.2 S6; story D1).
 *
 * A recovery phrase can hold an older key with wider limits than a new one,
 * or no limits at all. Its limits are read from the chosen wallet's finalized
 * device records (`Accounts` and `ProxyOwner`, the same read as the device
 * page). When that read is not possible the answer is "not known", never a
 * guess, and the screen asks the user to accept that in so many words.
 */
export type ImportedKeyLimits =
  | { state: "checking" }
  | { state: "known"; scope: DeviceScope }
  // No scope, or every market with no caps and no end: the widest key there is (review of sprint 4).
  | { state: "unlimited" }
  | { state: "unknown"; why: "no_wallet" | "read_failed" | "not_linked" };

const same = (a: string, b: string): boolean => {
  try { return sameAccount(a, b); } catch { return false; }
};

export const importedKeyLimits = (input: {
  address: string; main: string; snapshot: DeviceAccessSnapshot | undefined; failed: boolean;
}): ImportedKeyLimits => {
  if (!input.main) return { state: "unknown", why: "no_wallet" };
  if (input.failed) return { state: "unknown", why: "read_failed" };
  if (!input.snapshot || !same(input.snapshot.main, input.main)) return { state: "checking" };
  const device = input.snapshot.devices.find((d) => same(d.address, input.address));
  if (!device) return { state: "unknown", why: "not_linked" };
  const scope = device.scope;
  if (!scope || (scope.markets.length === 0 && scope.perOrder === null && scope.rolling === null && scope.expiresAt === null)) {
    return { state: "unlimited" };
  }
  return { state: "known", scope };
};
