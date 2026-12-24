import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import { withoutKeyLock } from "./keyLock";
import { sameAddress } from "./sameAddress";
import type { DecodedFile } from "@orderbook/core/hooks/useImportProxyAccount";

export type DecodedBackup = DecodedFile;

export type ParseResult =
  | { ok: true; file: DecodedBackup }
  | { ok: false; message: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Turn file text into something importable, or say precisely what is wrong.
 *
 * The shape check is deliberately loose about `encoding` internals and strict
 * about the two fields that make this a keyring backup at all - `address` and
 * `encoded`. A stricter check would reject files from other keyring versions
 * that would in fact import fine, and being wrong in that direction costs
 * someone their account.
 */
export const parseBackupFile = (text: string): ParseResult => {
  if (!text || !text.trim()) {
    return { ok: false, message: R.emptyBackup };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Names the likely cause rather than the parser's complaint. Someone who
    // picked a PDF does not need to hear about position 0.
    return {
      ok: false,
      message: R.invalidBackup,
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      message: R.invalidBackup,
    };
  }

  const address = parsed.address;
  const encoded = parsed.encoded;

  if (typeof address !== "string" || !address.trim()) {
    return {
      ok: false,
      message: R.missingAddress,
    };
  }

  if (typeof encoded !== "string" || !encoded.trim()) {
    return {
      ok: false,
      // Specifically worth naming: a file with an address and no key is what an
      // address book export looks like, and someone could reasonably expect it
      // to work.
      message: R.missingKey,
    };
  }

  // The file has a password of its own. A lock from another browser never opens it.
  const file = isRecord(parsed.meta) ? { ...parsed, meta: withoutKeyLock(parsed.meta) } : parsed;
  return { ok: true, file: file as unknown as DecodedBackup };
};

/**
 * Is this account already here?
 *
 * Checked BEFORE attempting the import, because re-importing is not an error
 * and should not be reported as one. Without this, a user who imports twice
 * gets whatever the keyring says about a duplicate, which is not a sentence
 * about their situation.
 */
export const alreadyImported = (
  address: string,
  localAddresses: (string | null | undefined)[]
): boolean => localAddresses.some((local) => sameAddress(local, address));

// Match known keyring refusals. Unrecognised diagnostics can describe an
// interrupted write and can contain wallet data, so keep them out of the UI.
export const describeImportError = (error: unknown): string => {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : "";
  if (message === "Password required to decode encrypted data") return R.needsFilePassword;
  if (message === "Unable to decode using the supplied passphrase") return R.wrongFilePassword;
  if (message.startsWith("Unable to decode non-pkcs8 type")) return R.unsupportedBackup;
  if ((isRecord(error) && error.name === "QuotaExceededError") || /^quota exceeded$/i.test(message)) {
    return R.storageFull;
  }
  return R.restoreUnknown;
};
