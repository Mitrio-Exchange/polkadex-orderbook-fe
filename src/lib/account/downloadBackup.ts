import type { KeyringPair } from "@polkadot/keyring/types";
import FileSaver from "file-saver";
import { backupFilename } from "./backup";
import { withoutKeyLock } from "./keyLock";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";

export const backupPasswordIssue = (password: string, repeated?: string): string | null => {
  if (typeof password !== "string" || Array.from(password.trim()).length < 12 || /^[\d\s]+$/.test(password)) return T.backupPasswordHelp;
  return repeated !== undefined && repeated !== password ? T.backupMismatch : null;
};

// File creation and download errors must reach the form. Return only after
// asking the browser to download; this cannot prove the user saved the file.
export const downloadKeyBackup = ({ account, password, backupPassword }: { account: KeyringPair; password?: string; backupPassword: string }): void => {
  const issue = backupPasswordIssue(backupPassword);
  if (issue) throw new Error(issue);
  const wasLocked = account.isLocked;
  let copy: KeyringPair | undefined;
  try {
    if (wasLocked) account.unlock(password);
    // toJson re-encodes the pair in place. Deriving an empty path clones a
    // substrate key, so the new file password never changes the live pair.
    copy = account.derive("", withoutKeyLock({ ...account.meta }));
    const blob = new Blob([JSON.stringify(copy.toJson(backupPassword))], { type: "application/json" });
    FileSaver.saveAs(blob, backupFilename(String(account.meta.name ?? ""), account.address));
  } finally {
    copy?.lock();
    if (wasLocked) account.lock();
  }
};
