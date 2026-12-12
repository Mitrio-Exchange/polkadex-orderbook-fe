import { canonicalAmountText } from "@/lib/amount/amountFormat";

export class BridgePrecisionError extends Error {
  constructor(readonly places: number) {
    super("Invalid bridge amount precision");
  }
}

export function fitsScale(amount: string, places: number): boolean {
  return Number.isInteger(places) && places > 0 && places <= 255 &&
    (amount.split(".")[1] ?? "").replace(/0+$/, "").length <= places;
}

// Both source networks require integer base units. Never round a transfer.
export function bridgeUnits(amount: string, places: number): bigint {
  const text = canonicalAmountText(amount);
  if (!text || !fitsScale(text, places)) throw new BridgePrecisionError(places);
  const [whole, fraction = ""] = text.split(".");
  const units = BigInt(whole + fraction.slice(0, places).padEnd(places, "0"));
  if (units <= 0n) throw new BridgePrecisionError(places);
  return units;
}
