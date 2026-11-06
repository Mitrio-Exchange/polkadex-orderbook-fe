import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { depositHash, depositInteger } from "./depositHistory";
import type { DepositIdentity } from "./depositRecovery";

// Shared by local journals and portable files; never retain extra fields.
export const depositIdentity = (p: DepositIdentity): DepositIdentity => {
  const local = typeof p.assetId === "string" && p.assetId.startsWith("local:") ? p.assetId.slice(6) : null;
  if (!depositHash(p.hash) || !depositHash(p.beforeHash) || !depositInteger(p.beforeBlock) ||
    !(p.assetId === "native" || local !== null && depositInteger(local, 128)) ||
    !depositInteger(p.units, 128) || p.units === "0" || !Number.isInteger(p.decimals) || p.decimals < 0 || p.decimals > 38 ||
    typeof p.ticker !== "string" || !p.ticker.trim() || p.ticker.length > 64) throw Error(T.readFailed);
  return { hash: p.hash, beforeBlock: p.beforeBlock, beforeHash: p.beforeHash, assetId: p.assetId, units: p.units, decimals: p.decimals, ticker: p.ticker };
};
export const depositPallet = (pallet: string) => pallet.charAt(0).toLowerCase() + pallet.slice(1);
