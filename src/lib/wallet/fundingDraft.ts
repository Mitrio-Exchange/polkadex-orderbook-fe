import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { parseDecimal, textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

export type FundingContext = { mainAddress: string; genesisHash: string; venueId: number; pallet: string };
export type FundingDraft = FundingContext & { version: 1; assetId: string; amount: string | null };
const decimal = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length > 100) return null;
  const text = canonicalAmountText(value);
  return text !== null && (parseDecimal(text)?.scale ?? 39) <= 38 ? text : null;
};

/** Exact amount missing from the known trading balance. Unknown never means zero. */
export function fundingShortfall(amount: string | null, available: string | null): string | null {
  const wanted = decimal(amount); const held = decimal(available);
  if (wanted === null || held === null) return null;
  const places = Math.max(parseDecimal(wanted)!.scale, parseDecimal(held)!.scale);
  const difference = textUnits(wanted, places)! - textUnits(held, places)!;
  return difference > 0n ? unitsText(difference, places) : null;
}

export function fundingContext(mainAddress: string, config: Omit<FundingContext, "mainAddress"> | null): FundingContext | null {
  return mainAddress && config ? { mainAddress, genesisHash: config.genesisHash, venueId: config.venueId, pallet: config.pallet } : null;
}

/** Navigation state is a suggestion, never authority to select a wallet or send. */
export function readFundingDraft(state: unknown, context: FundingContext | null): FundingDraft | null {
  if (!context || !state || typeof state !== "object" || !("addFunds" in state)) return null;
  const draft = state.addFunds;
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) return null;
  const d = draft as Record<string, unknown>;
  if (d.version !== 1 || Object.entries(context).some(([key, value]) => d[key] !== value) ||
    typeof d.assetId !== "string" || !/^(native|local:(0|[1-9][0-9]{0,38}))$/.test(d.assetId) ||
    (d.assetId !== "native" && BigInt(d.assetId.slice(6)) >= (1n << 128n))) return null;
  const amount = d.amount === null ? null : decimal(d.amount);
  if (d.amount !== null && (amount === null || parseDecimal(amount)!.digits <= 0n)) return null;
  return { version: 1, ...context, assetId: d.assetId, amount };
}

export function fundingState(context: FundingContext | null, assetId: string, amount: string | null): { addFunds: FundingDraft } | undefined {
  const draft = readFundingDraft({ addFunds: { version: 1, ...context, assetId, amount } }, context);
  return draft ? { addFunds: draft } : undefined;
}

/** The suggested amount must be representable, never silently rounded on send. */
export function exactFundingAmount(amount: string, decimals: unknown): boolean {
  if (typeof decimals !== "number" || !Number.isSafeInteger(decimals) || decimals < 0 || decimals > 38) return false;
  const text = decimal(amount);
  const units = text === null ? null : textUnits(text, decimals);
  return units !== null && units > 0n && units < (1n << 128n);
}
