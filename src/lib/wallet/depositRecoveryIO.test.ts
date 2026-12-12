import { expect, it, vi } from "vitest";
import FileSaver from "file-saver";
import { readDepositFile, downloadDepositFile } from "./depositRecoveryIO";
import { DEPOSIT_FILE_MAX_BYTES } from "./depositRecoveryFile";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
vi.mock("file-saver", () => ({ default: { saveAs: vi.fn() } }));
// Account byte normalization is exercised with the actual codec in Node tests.
vi.mock("@/venue/codec", () => ({ ss58: (s: string) => s, sameAccount: (a: string, b: string) => a === b }));
const hash = `0x${"aa".repeat(32)}`;
const text = JSON.stringify({ format: "venue-deposit-recovery", version: 1, hash, beforeBlock: "1000", beforeHash: hash,
  main: hash, genesisHash: hash, venueId: 0, pallet: "VenueSettlement", assetId: "native", units: "1234", decimals: 12, ticker: "UNIT", createdAt: 1 });
it("reads a real browser File and rejects an oversized file before invoking FileReader", async () => {
  expect(await readDepositFile(new File([text], "transfer.json", { type: "application/json" }))).toBe(text);
  const read = vi.spyOn(FileReader.prototype, "readAsText");
  await expect(readDepositFile(new File(["x".repeat(DEPOSIT_FILE_MAX_BYTES + 1)], "large.json"))).rejects.toThrow(T.fileTooLarge);
  expect(read).not.toHaveBeenCalled(); read.mockRestore();
});
it("reports a failed or aborted file read", async () => {
  const read = vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function(this: FileReader) { this.dispatchEvent(new Event("error")); });
  await expect(readDepositFile(new File([text], "transfer.json"))).rejects.toThrow(T.fileReadFailed);
  read.mockImplementation(function(this: FileReader) { this.dispatchEvent(new Event("abort")); });
  await expect(readDepositFile(new File([text], "transfer.json"))).rejects.toThrow(T.fileReadFailed); read.mockRestore();
});
it("downloads only a validated public file as a JSON Blob", async () => {
  expect(downloadDepositFile(text)).toBe("requested");
  expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), "transfer-aaaaaaaaaaaa.json");
  const blob = vi.mocked(FileSaver.saveAs).mock.calls[0][0] as Blob;
  expect(blob.type).toBe("application/json");
  expect(JSON.parse(await readDepositFile(new File([blob], "saved.json")))).toMatchObject({ hash, units: "1234" });
  expect(() => downloadDepositFile("bad")).toThrow(); expect(FileSaver.saveAs).toHaveBeenCalledOnce();
});

it("reports an uncertain browser handoff without disclosing the error", () => {
  vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("private browser details"); });
  expect(downloadDepositFile(text)).toBe("unknown");
});
