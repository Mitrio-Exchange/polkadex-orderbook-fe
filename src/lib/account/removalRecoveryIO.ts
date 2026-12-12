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

// A failure before saveAs means the browser never received a download request.
export const downloadRemovalFile = (text: string): "requested" | "unknown" => {
  const file = parseRemovalRecovery(text);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  try {
    FileSaver.saveAs(blob, `removal-request-${file.hash.slice(2, 14)}.json`);
    return "requested";
  } catch {
    return "unknown";
  }
};
