import { sameAccount, ss58 } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { historyHash, historyHeight } from "./removalHistory";
import type { RemovalAttempt } from "./deviceRemoval";

export const RECOVERY_FILE_MAX_BYTES = 16 * 1024;
export type RecoveryConfig = { genesisHash: string; venueId: number; pallet: string };
export type RemovalRecoveryFile = RecoveryConfig & {
  format: "venue-removal-recovery"; version: 1; main: string; proxy: string; hash: string;
  beforeBlock: string; createdAt: number;
};
const keys = ["format", "version", "genesisHash", "venueId", "pallet", "main", "proxy", "hash", "beforeBlock", "createdAt"];
const fail = (message: string): never => { throw new VenueError({ kind: "invalid", reason: "removal_recovery_file", message }); };

export const parseRemovalRecovery = (text: string): RemovalRecoveryFile => {
  if (typeof text !== "string") return fail(T.fileInvalid);
  if (text.length > RECOVERY_FILE_MAX_BYTES || new TextEncoder().encode(text).length > RECOVERY_FILE_MAX_BYTES) return fail(T.fileTooLarge);
  try {
    const f = JSON.parse(text) as RemovalRecoveryFile;
    if (!f || typeof f !== "object" || Array.isArray(f) || Object.keys(f).length !== keys.length ||
      Object.keys(f).some((key) => !keys.includes(key)) || f.format !== "venue-removal-recovery" || f.version !== 1 ||
      !historyHash(f.genesisHash) || !historyHash(f.hash) || !historyHeight(f.beforeBlock) ||
      !Number.isSafeInteger(f.createdAt) || f.createdAt < 0 || !Number.isSafeInteger(f.venueId) || f.venueId < 0 || f.venueId > 0xffffffff ||
      typeof f.pallet !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(f.pallet) ||
      typeof f.main !== "string" || typeof f.proxy !== "string") return fail(T.fileInvalid);
    return { format: "venue-removal-recovery", version: 1, genesisHash: f.genesisHash.toLowerCase(), venueId: f.venueId, pallet: f.pallet,
      main: ss58(f.main), proxy: ss58(f.proxy), hash: f.hash.toLowerCase(), beforeBlock: f.beforeBlock, createdAt: f.createdAt };
  } catch { return fail(T.fileInvalid); }
};

export const assertRecoveryContext = (file: RemovalRecoveryFile, main: string, config: RecoveryConfig): void => {
  if (!sameAccount(file.main, main)) return fail(T.fileWallet);
  if (file.genesisHash.toLowerCase() !== config.genesisHash.toLowerCase() || file.venueId !== config.venueId || file.pallet !== config.pallet) return fail(T.fileNetwork);
};

// Explicit fields only, even if the in-memory record contains extra properties.
// A portable file carries no claim of success and no trusted search coverage.
export const encodeRemovalRecovery = (attempt: RemovalAttempt, config: RecoveryConfig): string => JSON.stringify(parseRemovalRecovery(JSON.stringify({
  format: "venue-removal-recovery", version: 1, genesisHash: config.genesisHash, venueId: config.venueId, pallet: config.pallet,
  main: attempt.main, proxy: attempt.proxy, hash: attempt.hash, beforeBlock: attempt.beforeBlock, createdAt: attempt.createdAt,
})), null, 2);
