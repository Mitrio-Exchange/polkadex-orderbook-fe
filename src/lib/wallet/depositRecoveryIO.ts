import FileSaver from "file-saver";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { DEPOSIT_FILE_MAX_BYTES, parseDepositRecovery } from "./depositRecoveryFile";

export const readDepositFile = (file: File): Promise<string> => new Promise((resolve, reject) => {
  if (file.size > DEPOSIT_FILE_MAX_BYTES) { reject(Error(T.fileTooLarge)); return; }
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(Error(T.fileReadFailed));
  reader.onerror = reader.onabort = () => reject(Error(T.fileReadFailed));
  reader.readAsText(file);
});

// FileSaver owns Blob URL cleanup. A browser download request is not evidence
// that the user kept the file, so it never changes the journal or its result.
export function downloadDepositFile(text: string): void {
  const file = parseDepositRecovery(text);
  FileSaver.saveAs(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), `transfer-${file.hash.slice(2, 14)}.json`);
}
