/**
 * Read a trading-account backup file, and refuse it clearly when it is wrong.
 *
 * WHY THE PARSING IS SEPARATE FROM THE IMPORT
 * `useImportProxyAccount` does `wallet.import(file, password)` and, on failure,
 * `onError: (e) => console.log("Error", e)`. So every distinct way an import can
 * fail - not JSON, JSON of the wrong shape, right file and wrong password, a key
 * this browser already holds - arrives at the user as the same nothing.
 *
 * These are four different problems with four different next actions:
 *
 *   not JSON            you picked the wrong file
 *   wrong shape         this is a file, but not a trading-account backup
 *   wrong password      the file is right, the password is not
 *   already imported    nothing to do, and nothing is wrong
 *
 * Collapsing them into a silent failure makes the last one look like the third,
 * which sends someone hunting for a password that was never the problem.
 *
 * Import-free: no keyring, no FileReader, no React. The caller does the I/O and
 * hands the text here.
 */

/** The shape `wallet.import` needs. Deliberately minimal. */
export type DecodedBackup = {
  address: string;
  encoded: string;
  encoding: { content: string[]; type: string[]; version: string };
  meta: { name: string; whenCreated: number };
};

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
    return { ok: false, message: "That file is empty." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Names the likely cause rather than the parser's complaint. Someone who
    // picked a PDF does not need to hear about position 0.
    return {
      ok: false,
      message: "That file is not a backup file. Choose the .json file you downloaded.",
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      message: "That file is not a backup file. Choose the .json file you downloaded.",
    };
  }

  const address = parsed.address;
  const encoded = parsed.encoded;

  if (typeof address !== "string" || !address.trim()) {
    return {
      ok: false,
      message: "That file has no account address in it, so it is not a trading-account backup.",
    };
  }

  if (typeof encoded !== "string" || !encoded.trim()) {
    return {
      ok: false,
      // Specifically worth naming: a file with an address and no key is what an
      // address book export looks like, and someone could reasonably expect it
      // to work.
      message: "That file has an address but no key in it, so it cannot sign anything.",
    };
  }

  return { ok: true, file: parsed as unknown as DecodedBackup };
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
): boolean => localAddresses.some((a) => a === address);

/**
 * What went wrong when the keyring rejected the import.
 *
 * By the time this is called the file has already parsed and had the right
 * shape, so the overwhelmingly likely cause is the password. Saying so directly
 * beats a decode error the user has no vocabulary for.
 */
export const describeImportError = (error: unknown): string => {
  const raw =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";

  if (/decode|passphrase|password|decrypt/i.test(raw)) {
    return "That password did not work. It is the password that was set on the account when the backup was made.";
  }

  return raw ? `Could not import: ${raw}` : "Could not import that file.";
};
