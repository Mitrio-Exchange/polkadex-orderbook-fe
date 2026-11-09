import FileSaver from "file-saver";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { VenueError } from "@/venue/errors";
import { parseRemovalRecovery, RECOVERY_FILE_MAX_BYTES } from "./removalRecoveryFile";

export const readRemovalFile = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const fail = (message: string) => reject(new VenueError({ kind: "invalid", message }));
  if (file.size > RECOVERY_FILE_MAX_BYTES) { fail(T.fileTooLarge); return; }
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : fail(T.fileReadFailed);
  reader.onerror = reader.onabort = () => fail(T.fileReadFailed);
  reader.readAsText(file);
});

// The browser accepting a download does not prove that the user kept the file.
export const downloadRemovalFile = (text: string): void => {
  const file = parseRemovalRecovery(text);
  FileSaver.saveAs(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
    `removal-request-${file.hash.slice(2, 14)}.json`);
};
