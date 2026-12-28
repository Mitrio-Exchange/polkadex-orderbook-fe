import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { parseDecimal, textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

/** Exact observations only. A numeric approximation cannot recover lost units. */
export function balanceText(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 100) return null;
  const text = canonicalAmountText(value);
  return text !== null && (parseDecimal(text)?.scale ?? 39) <= 38 ? text : null;
}

export function coinUnits(value: unknown, decimals: number): bigint | null {
  if (!Number.isSafeInteger(decimals) || decimals < 0 || decimals > 38) return null;
  const exact = balanceText(value);
  const units = exact === null ? null : textUnits(exact, decimals);
  return units !== null && units < (1n << 128n) ? units : null;
}

export type ExactCapacityInput = {
  isNative: boolean;
  source: string | null;
  native: string | null;
  fee: string | null;
  reserve: string | null;
  fromWallet: boolean;
};
export type ExactCapacity = { max: string | null; blocked: "fee" | "reserve" | "empty" | null };

/** All subtraction and comparison uses integers at a shared decimal scale. */
export function exactCapacity(input: ExactCapacityInput): ExactCapacity {
  const texts = [input.source, input.native, input.fee, input.reserve].map(balanceText);
  const scale = Math.max(0, ...texts.map(t => t === null ? 0 : parseDecimal(t)!.scale));
  const [source, native, fee, reserve] = texts.map(t => t === null ? null : textUnits(t, scale)!);
  const known = (max: bigint): ExactCapacity => ({ max: unitsText(max, scale), blocked: null });
  const blocked = (reason: ExactCapacity["blocked"]): ExactCapacity => ({ max: null, blocked: reason });
  if (source === 0n) return blocked("empty");
  // A withdrawal request has no chain fee. Its later claim is a separate action.
  if (!input.fromWallet) return source === null ? knownUnknown() : known(source);
  if (native !== null && fee !== null && native < fee) return blocked("fee");
  if (source === null) return knownUnknown();
  // Another coin leaves the network coin for the fee alone, and part of that must stay as well.
  if (!input.isNative) return native !== null && reserve !== null && native - (fee ?? 0n) < reserve ? blocked("reserve") : known(source);
  if (reserve !== null && source <= reserve) return blocked("reserve");
  if (fee === null || reserve === null) return knownUnknown();
  const max = source - fee - reserve;
  return max > 0n ? known(max) : blocked("reserve");
}
const knownUnknown = (): ExactCapacity => ({ max: null, blocked: null });
