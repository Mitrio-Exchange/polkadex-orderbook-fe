/**
 * How a trading account leaves this browser, and what each way is worth.
 *
 * WHY THIS MATTERS MORE THAN IT LOOKS
 * The trading key exists in exactly one browser. If it is lost, funds are safe -
 * they belong to the funding account - but open orders placed from that trading
 * account can only be cancelled from a browser that still holds its key. So the
 * backup story is not a convenience feature, it is the difference between a
 * recoverable mistake and a permanent one.
 *
 * A CORRECTION I OWE THE USER
 * MM already ships this message when a key is missing:
 *
 *     "This trading account's key is not in this browser. Import its recovery
 *      phrase here, or switch to an account you created on this device."
 *
 * That is wrong for most people, and I wrote it. **A recovery phrase cannot be
 * recovered from a keyring pair.** The mnemonic is generated once, displayed
 * once on the creation screen, and never derivable again. Anyone who dismissed
 * that screen has no phrase to import and never will.
 *
 * The artifact that actually travels is the ENCRYPTED JSON, produced by
 * `pair.toJson(password)`. That is what export must offer and what the message
 * must name.
 *
 * Import-free: no keyring, no React, no file system.
 */

export type BackupArtifact = "mnemonic" | "json";

/**
 * Can this account be exported from here?
 *
 * Only if we hold the pair. An account registered on chain whose key lives
 * elsewhere cannot be exported here by definition - and offering an export
 * button for it would promise a file that cannot be produced.
 */
export const canExport = (heldLocally: boolean): boolean => heldLocally;

/**
 * What a user can still obtain, given what they did at creation.
 *
 * `sawMnemonicAtCreation` is not something we can know for certain - we know
 * whether we are still holding it in memory from this session, which is not the
 * same as whether they wrote it down. So this deliberately reports the mnemonic
 * as available only while it is genuinely still in hand.
 */
export const availableArtifacts = ({
  heldLocally,
  mnemonicInHand,
}: {
  heldLocally: boolean;
  mnemonicInHand: boolean;
}): BackupArtifact[] => {
  const out: BackupArtifact[] = [];
  if (mnemonicInHand) out.push("mnemonic");
  if (heldLocally) out.push("json");
  return out;
};

/**
 * What to tell someone whose key is in another browser.
 *
 * Replaces the "import its recovery phrase" wording, which assumed an artifact
 * most users do not have. Names the JSON file first because it is the one that
 * can still be produced from the other browser, and says where to get it -
 * "import a backup" with no statement of where backups come from is a dead end
 * of the same kind.
 */
export const keyElsewhereMessage = (): string =>
  "This trading account's key is only in the browser that created it. Export a backup file there, then import it here. If you saved the recovery phrase when you created the account, you can import that instead.";

export type ExportOutcome = { ok: true } | { ok: false; message: string };

/**
 * Turn an export failure into something a person can act on.
 *
 * The provider's `onExportTradeAccount` wraps its whole body in
 * `catch (error) { console.log("error", error) }`. A wrong password therefore
 * produces no file, no message and no clue - the user clicks Export and nothing
 * whatsoever happens, which reads as a broken button rather than a rejected
 * password.
 *
 * Same shape as the toast crash in the handover: the one path whose job is to
 * hand something over destroys the explanation of why it did not.
 */
export const describeExportError = (error: unknown): string => {
  const raw =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";

  // The keyring's wrong-password error is a decoding message the user has no
  // reason to understand, and there is exactly one thing it can mean here.
  if (/decode|passphrase|password|decrypt/i.test(raw)) {
    return "That password did not work. It is the password you set for this trading account.";
  }

  // Anything else is genuinely unexpected, so it keeps its own words rather
  // than being flattened into a shrug.
  return raw ? `Could not export: ${raw}` : "Could not export this account.";
};

/**
 * A filename someone can identify a year later.
 *
 * Includes the address, because a user with three trading accounts and three
 * files called `trading-account.json` has no backup at all - they have a puzzle.
 */
export const backupFilename = (name: string | undefined, address: string): string => {
  const safeName = (name || "trading-account").replace(/[^a-zA-Z0-9-_]/g, "-");
  const shortAddress = address ? address.slice(0, 8) : "unknown";
  return `${safeName}-${shortAddress}.json`;
};
