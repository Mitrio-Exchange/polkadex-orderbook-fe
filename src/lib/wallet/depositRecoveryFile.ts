import { sameAccount, ss58 } from "@/venue/codec";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { depositHash } from "./depositHistory";
import { depositIdentity, depositPallet } from "./depositIdentity";
import type { DepositConfig, DepositIdentity, SavedDeposit } from "./depositRecovery";

export const DEPOSIT_FILE_MAX_BYTES = 16 * 1024;
export type DepositRecoveryFile = DepositConfig & DepositIdentity & {
  format: "venue-deposit-recovery"; version: 1; main: string; createdAt: number;
};
const keys = ["format", "version", "genesisHash", "venueId", "pallet", "main", "hash", "beforeBlock", "beforeHash",
  "assetId", "units", "decimals", "ticker", "createdAt"];
export function parseDepositRecovery(text: string): DepositRecoveryFile {
  if (typeof text !== "string") throw Error(T.fileInvalid);
  if (text.length > DEPOSIT_FILE_MAX_BYTES || new TextEncoder().encode(text).length > DEPOSIT_FILE_MAX_BYTES) throw Error(T.fileTooLarge);
  try {
    const f = JSON.parse(text) as DepositRecoveryFile;
    if (!f || typeof f !== "object" || Array.isArray(f) || Object.keys(f).length !== keys.length ||
      Object.keys(f).some(key => !keys.includes(key)) || f.format !== "venue-deposit-recovery" || f.version !== 1 ||
      !depositHash(f.genesisHash) || !Number.isInteger(f.venueId) || f.venueId < 0 || f.venueId > 0xffffffff ||
      typeof f.pallet !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(f.pallet) ||
      typeof f.main !== "string" || !Number.isSafeInteger(f.createdAt) || f.createdAt < 0) throw Error(T.fileInvalid);
    return { ...depositIdentity(f), format: "venue-deposit-recovery", version: 1,
      hash: f.hash.toLowerCase(), beforeHash: f.beforeHash.toLowerCase(), genesisHash: f.genesisHash.toLowerCase(),
      venueId: f.venueId, pallet: depositPallet(f.pallet), main: ss58(f.main), createdAt: f.createdAt };
  } catch { throw Error(T.fileInvalid); }
}
export function assertDepositFileContext(file: DepositRecoveryFile, main: string, config: DepositConfig): void {
  if (!sameAccount(file.main, main)) throw Error(T.fileWallet);
  if (file.genesisHash.toLowerCase() !== config.genesisHash.toLowerCase() || file.venueId !== config.venueId ||
    depositPallet(file.pallet) !== depositPallet(config.pallet)) throw Error(T.fileNetwork);
}
// A locator, never proof of success or a trusted search cursor. No executable
// request, endpoint URL or arbitrary property can travel with this file.
export const encodeDepositRecovery = (a: SavedDeposit, config: DepositConfig): string => JSON.stringify(parseDepositRecovery(JSON.stringify({
  ...depositIdentity(a), format: "venue-deposit-recovery", version: 1, main: a.main, createdAt: a.createdAt,
  genesisHash: config.genesisHash, venueId: config.venueId, pallet: config.pallet,
})), null, 2);
