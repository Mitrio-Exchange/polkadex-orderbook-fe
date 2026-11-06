import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DepositRecoveryFile } from "./DepositRecoveryFile";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import * as io from "@/lib/wallet/depositRecoveryIO";
vi.mock("@/lib/wallet/depositRecoveryIO", async load => ({ ...await load<typeof io>(), downloadDepositFile: vi.fn() }));
const file = { hash: `0x${"aa".repeat(32)}`, main: "wallet-a", units: "2500001", decimals: 6, ticker: "VQ", assetId: "local:7" };
const r = { main: "wallet-a", attempt: null as typeof file | null, loading: false, failed: false, busy: false,
  previewFile: vi.fn(), restore: vi.fn(), exportFile: vi.fn() };
beforeEach(() => {
  r.main = "wallet-a"; r.attempt = null; r.loading = r.failed = r.busy = false;
  r.previewFile.mockReset().mockReturnValue(file); r.restore.mockReset().mockResolvedValue(undefined); r.exportFile.mockReset().mockReturnValue("public file");
  vi.mocked(io.downloadDepositFile).mockReset();
});
const view = (onReviewChange = vi.fn()) => render(<DepositRecoveryFile recovery={r as never} onReviewChange={onReviewChange} />);
const choose = async () => {
  await userEvent.click(screen.getByText(T.fileTitle));
  await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["public file"], "transfer.json", { type: "application/json" }));
};
it("lets the user close a preview and read the same file again without writing", async () => {
  const pending = vi.fn(); view(pending); await choose();
  await screen.findByRole("button", { name: T.fileUse }); expect(pending).toHaveBeenLastCalledWith(true);
  await userEvent.click(screen.getByRole("button", { name: T.fileCancel }));
  expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument(); expect(pending).toHaveBeenLastCalledWith(false);
  await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["public file"], "transfer.json"));
  await screen.findByRole("button", { name: T.fileUse }); expect(r.previewFile).toHaveBeenCalledTimes(2); expect(r.restore).not.toHaveBeenCalled();
});
it("shows validation and storage failures, and keeps a usable retry", async () => {
  r.previewFile.mockImplementationOnce(() => { throw Error(T.fileWallet); }); view(); await choose();
  expect(await screen.findByRole("alert")).toHaveTextContent(T.fileWallet);
  expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument();
  await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["public file"], "transfer.json"));
  r.restore.mockRejectedValueOnce(Error(T.fileStoreFailed));
  await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
  expect(await screen.findByRole("alert")).toHaveTextContent(T.fileStoreFailed);
  expect(screen.getByRole("button", { name: T.fileUse })).toBeEnabled();
});
it("discards a late FileReader result after a wallet change or another tab's save", async () => {
  let finish!: (text: string) => void;
  const read = vi.spyOn(io, "readDepositFile").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const page = view(); await choose(); expect(screen.getByText(T.fileReading)).toBeInTheDocument();
  r.main = "wallet-b"; page.rerender(<DepositRecoveryFile recovery={r as never} />);
  await act(async () => { finish("public file"); });
  expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument(); expect(r.previewFile).not.toHaveBeenCalled();
  await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["public file"], "transfer.json"));
  r.attempt = file; page.rerender(<DepositRecoveryFile recovery={r as never} />);
  await act(async () => { finish("public file"); });
  expect(screen.getByRole("button", { name: T.fileSave })).toBeInTheDocument(); expect(r.restore).not.toHaveBeenCalled(); read.mockRestore();
});
it("downloads a public reference and reports a failed download without clearing the record", async () => {
  r.attempt = file; view();
  await userEvent.click(screen.getByRole("button", { name: T.fileSave }));
  expect(r.exportFile).toHaveBeenCalledWith(file.hash); expect(io.downloadDepositFile).toHaveBeenCalledWith("public file");
  expect(screen.getByText(T.fileDownload)).toBeInTheDocument();
  vi.mocked(io.downloadDepositFile).mockImplementationOnce(() => { throw Error("blocked"); });
  await userEvent.click(screen.getByRole("button", { name: T.fileSave }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(T.fileDownloadFailed));
  expect(screen.queryByText(T.fileDownload)).not.toBeInTheDocument(); expect(r.attempt).toBe(file);
});
