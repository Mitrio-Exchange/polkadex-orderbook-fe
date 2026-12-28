import type { Transaction } from "@orderbook/core/utils/orderbookService/types";
import { parseDecimal, textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { balanceText, coinUnits } from "./exactCapacity";
import { transferStatusKind, type TransferDirection, type TransferStatusKind } from "./transferStatus";

const MOVING: ReadonlySet<TransferStatusKind> = new Set(["adding", "requested", "notReady", "ready", "held"]);

/** Coins that left one side and are not on the other yet, per coin ID. Null: some are, but the amount is not known. */
export function onTheWay(rows: readonly Transaction[], direction: TransferDirection): Map<string, string | null> {
  const units = new Map<string, bigint | null>();
  const places = new Map<string, number>();
  for (const row of rows) {
    if (!row.asset || !MOVING.has(transferStatusKind(row.status, direction))) continue;
    const { id, decimal } = row.asset;
    const more = coinUnits(row.amountText, decimal);
    const sum = units.has(id) ? units.get(id)! : 0n;
    units.set(id, sum === null || more === null ? null : sum + more);
    places.set(id, decimal);
  }
  return new Map([...units].map(([id, sum]) => [id, sum === null ? null : unitsText(sum, places.get(id)!)]));
}

/** The exact sum of two amounts; null when either is not known. */
export function addText(first: string | null, second: string | null): string | null {
  const a = balanceText(first), b = balanceText(second);
  if (a === null || b === null) return null;
  const scale = Math.max(parseDecimal(a)!.scale, parseDecimal(b)!.scale);
  return unitsText(textUnits(a, scale)! + textUnits(b, scale)!, scale);
}
