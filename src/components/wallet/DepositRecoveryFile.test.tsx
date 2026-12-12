import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DepositRecoveryFile } from "./DepositRecoveryFile";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import * as io from "@/lib/wallet/depositRecoveryIO";
import FileSaver from "file-saver";
import { venueConfig } from "@/config/venue";
import type { SavedDeposit } from "@/lib/wallet/depositRecovery";
import { encodeDepositRecovery } from "@/lib/wallet/depositRecoveryFile";
vi.mock("file-saver", () => ({ default: { saveAs: vi.fn() } }));
const config = venueConfig.ok ? venueConfig.config : (() => { throw Error("test env required"); })();
const hash = `0x${"aa".repeat(32)}`;
const file = { hash, main: `0x${"11".repeat(32)}`, units: "2500001", decimals: 6, ticker: "VQ", assetId: "local:7",
  version: 1, beforeBlock: "1000", beforeHash: hash, createdAt: 1, outcome: { state: "unknown", hash } } as const;
const encoded = encodeDepositRecovery(file, config);
const r = { main: String(file.main), attempt: null as SavedDeposit | null, loading: false, failed: false, busy: false,
  previewFile: vi.fn(), restore: vi.fn(), exportFile: vi.fn() };
beforeEach(() => {
  r.main = file.main; r.attempt = null; r.loading = r.failed = r.busy = false;
  r.previewFile.mockReset().mockReturnValue(file); r.restore.mockReset().mockResolvedValue(undefined); r.exportFile.mockReset().mockReturnValue(encoded);
  vi.mocked(FileSaver.saveAs).mockReset();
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
  const retry = screen.getByRole("button", { name: T.fileUse });
  expect(retry).toBeEnabled();
  expect(retry).toHaveAccessibleDescription([T.fileReview, T.fileBlocks, T.fileStoreFailed].join(" "));
  expect(screen.getByLabelText(T.fileChoose)).not.toHaveAttribute("aria-invalid", "true");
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
  expect(r.exportFile).toHaveBeenCalledWith(file.hash); expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), "transfer-aaaaaaaaaaaa.json");
  expect(screen.getByText(T.fileDownload)).toBeInTheDocument();
  vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("blocked"); });
  await userEvent.click(screen.getByRole("button", { name: T.fileSave }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(T.fileDownloadFailed));
  expect(screen.queryByText(T.fileDownload)).not.toBeInTheDocument(); expect(r.attempt).toBe(file);
});

it("names the transfer download and points to the browser downloads after keyboard activation", async () => {
  r.attempt = file;
  view();
  const action = screen.getByRole("button", { name: T.fileSave });
  expect(action).toHaveAccessibleName("Download transfer file");
  expect(action).toHaveAccessibleDescription(expect.stringContaining(T.filePublic));
  action.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("status")).toHaveTextContent(/check your downloads for the transfer file/i);
  expect(action).toHaveAccessibleDescription(expect.stringContaining(T.fileDownload));
  expect(r.attempt).toBe(file);
});

it("separates a missing transfer from an uncertain browser download", async () => {
  r.attempt = file;
  r.exportFile.mockImplementationOnce(() => { throw Error("private journal details"); });
  view();
  await userEvent.click(screen.getByRole("button", { name: T.fileSave }));
  expect(FileSaver.saveAs).not.toHaveBeenCalled();
  const error = screen.getByRole("alert");
  expect(error).toHaveTextContent(/reload.*check.*saved transfer/i);
  expect(error).not.toHaveTextContent(/private|download/i);
  expect(r.attempt).toBe(file);
});

it("keeps the browser result uncertain and clears earlier download feedback", async () => {
  r.attempt = file;
  view();
  const action = screen.getByRole("button", { name: T.fileSave });
  await userEvent.click(action);
  expect(screen.getByRole("status")).toHaveTextContent(T.fileDownload);
  vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("private browser details"); });
  await userEvent.click(action);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  const error = screen.getByRole("alert");
  expect(error).toHaveTextContent(/could not confirm.*check your downloads before/i);
  expect(error).not.toHaveTextContent(/private/i);
  expect(r.attempt).toBe(file);
});

it.each([{ units: "2" }, { ticker: "OTHER" }, { beforeBlock: "999" }, { createdAt: 2 }])(
  "refuses changed public details even with the same transfer hash %o", async change => {
    r.attempt = file;
    r.exportFile.mockReturnValueOnce(encodeDepositRecovery({ ...file, ...change }, config));
    view();
    const action = screen.getByRole("button", { name: T.fileSave });
    await userEvent.click(action);
    expect(FileSaver.saveAs).not.toHaveBeenCalled();
    const error = screen.getByRole("alert");
    expect(error).toHaveTextContent(/reload.*saved transfer/i);
    expect(action).toHaveAccessibleDescription(expect.stringContaining(error.textContent!));
    await userEvent.click(action);
    expect(FileSaver.saveAs).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

it("keeps feedback across status updates but clears it when the displayed amount changes", async () => {
  r.attempt = file;
  const page = view();
  const action = screen.getByRole("button", { name: T.fileSave });
  await userEvent.click(action);
  r.attempt = { ...file, outcome: { state: "failed", hash } };
  page.rerender(<DepositRecoveryFile recovery={r as never} />);
  expect(screen.getByRole("status")).toHaveTextContent(T.fileDownload);
  r.attempt = { ...file, units: "99" };
  page.rerender(<DepositRecoveryFile recovery={r as never} />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(action).not.toHaveAccessibleDescription(expect.stringContaining(T.fileDownload));
});

it("gives transfer file controls a touch target and explains the file before use", async () => {
  view();
  await choose();
  const use = await screen.findByRole("button", { name: T.fileUse });
  const picker = screen.getByLabelText(T.fileChoose);
  for (const element of [screen.getByText(T.fileTitle), picker, screen.getByText(T.details), use, screen.getByRole("button", { name: T.fileCancel })]) {
    expect(element).toHaveClass("min-h-[44px]");
  }
  expect(picker).toHaveAccessibleDescription(`${T.fileOpenHelp} ${T.filePublic}`);
  expect(use).toHaveAccessibleDescription(`${T.fileReview} ${T.fileBlocks}`);
});

it("returns to the transfer file picker after keyboard cancellation without saving", async () => {
  view();
  await choose();
  const close = await screen.findByRole("button", { name: T.fileCancel });
  close.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByLabelText(T.fileChoose)).toHaveFocus();
  expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument();
  expect(r.restore).not.toHaveBeenCalled();
});

it("links a rejected transfer file to the picker and clears the error on correction", async () => {
  r.previewFile.mockImplementationOnce(() => { throw Error(T.fileWallet); });
  view();
  await choose();
  await screen.findByRole("alert");
  const picker = screen.getByLabelText(T.fileChoose);
  expect(picker).toHaveAttribute("aria-invalid", "true");
  expect(picker).toHaveAccessibleDescription(expect.stringContaining(T.fileWallet));
  await userEvent.upload(picker, new File(["public file"], "transfer.json"));
  await screen.findByRole("button", { name: T.fileUse });
  expect(picker).not.toHaveAttribute("aria-invalid", "true");
  expect(picker).not.toHaveAccessibleDescription(expect.stringContaining(T.fileWallet));
  expect(r.restore).not.toHaveBeenCalled();
});

it("keeps a cancelled file read from reopening the review or moving focus", async () => {
  let finish!: (value: string) => void;
  const read = vi.spyOn(io, "readDepositFile").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  try {
    view();
    await choose();
    const close = screen.getByRole("button", { name: T.fileCancel });
    close.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByLabelText(T.fileChoose)).toHaveFocus();
    const summary = screen.getByText(T.fileTitle);
    summary.focus();
    await act(async () => { finish("public file"); });
    expect(summary).toHaveFocus();
    expect(r.previewFile).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument();
  } finally { read.mockRestore(); }
});

it("returns to the file disclosure if a refresh disables the picker during review", async () => {
  const page = view();
  await choose();
  const close = await screen.findByRole("button", { name: T.fileCancel });
  r.loading = true;
  page.rerender(<DepositRecoveryFile recovery={r as never} />);
  expect(screen.getByLabelText(T.fileChoose)).toBeDisabled();
  close.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByText(T.fileTitle)).toHaveFocus();
  expect(r.restore).not.toHaveBeenCalled();
});

it("keeps unexpected preview errors out of transfer file guidance", async () => {
  r.previewFile.mockImplementationOnce(() => { throw Error("private-file.json: wallet-a"); });
  view();
  await choose();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(T.fileReadFailed);
  expect(alert).not.toHaveTextContent(/private-file|wallet-a/);
  expect(screen.getByLabelText(T.fileChoose)).toHaveAccessibleDescription(expect.stringContaining(T.fileReadFailed));
  expect(r.restore).not.toHaveBeenCalled();
});

it("keeps browser read failures private even if they resemble a save error", async () => {
  const read = vi.spyOn(io, "readDepositFile").mockRejectedValueOnce(Error(T.fileStoreFailed));
  try {
    view();
    await choose();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
    expect(r.previewFile).not.toHaveBeenCalled();
  } finally { read.mockRestore(); }
});

it("keeps unexpected restore failures private and leaves the transfer preview available", async () => {
  r.restore.mockRejectedValueOnce(Error("lock failed for wallet-a: private-path"));
  view();
  await choose();
  const action = await screen.findByRole("button", { name: T.fileUse });
  await userEvent.click(action);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/check.*saved details before/i);
  expect(alert).not.toHaveTextContent(/private-path|wallet-a|lock failed/i);
  expect(action).toHaveAccessibleDescription(expect.stringContaining(T.fileStoreFailed));
  expect(action).toBeEnabled();
  expect(r.restore).toHaveBeenCalledOnce();
});

it.each([T.fileInvalid, T.fileTooLarge, T.fileNetwork, T.fileWallet, T.fileChanged])(
  "preserves the specific preview remedy for %s", async message => {
    r.previewFile.mockImplementationOnce(() => { throw Error(message); });
    view();
    await choose();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(r.restore).not.toHaveBeenCalled();
  },
);

it.each([T.fileInvalid, T.fileTooLarge, T.fileNetwork, T.fileWallet, T.fileChanged,
  T.noLocks, T.otherTab, T.blocked, T.readFailed])("keeps a known restore remedy for %s", async message => {
  r.restore.mockRejectedValueOnce(Error(message));
  view();
  await choose();
  await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
});

it("keeps a failed save confirmation uncertain and gives a check before retrying", async () => {
  r.restore.mockRejectedValueOnce(Error(T.fileStoreFailed));
  view();
  await choose();
  await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not confirm.*saved.*check saved details before/i);
});

it("does not show a preview remedy with a private suffix", async () => {
  r.previewFile.mockImplementationOnce(() => { throw Error(T.fileWallet + " private-path"); });
  view();
  await choose();
  expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
});

it("preserves the size remedy before preview without revealing the filename", async () => {
  view();
  await userEvent.click(screen.getByText(T.fileTitle));
  await userEvent.upload(screen.getByLabelText(T.fileChoose), new File(["x".repeat(16385)], "private-file.json"));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(T.fileTooLarge);
  expect(alert).not.toHaveTextContent("private-file");
  expect(r.previewFile).not.toHaveBeenCalled();
});

it("does not mislabel an initial file read as a wallet mismatch", async () => {
  const read = vi.spyOn(io, "readDepositFile").mockRejectedValueOnce(Error(T.fileWallet));
  try {
    view();
    await choose();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
  } finally { read.mockRestore(); }
});

it("keeps non-error rejections out of file guidance", async () => {
  r.previewFile.mockImplementationOnce(() => { throw "private-file.json"; });
  view();
  await choose();
  expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
});

it("focuses the transfer save warning on each failed keyboard attempt", async () => {
  r.restore.mockRejectedValue(Error(T.fileStoreFailed));
  view();
  await choose();
  const action = await screen.findByRole("button", { name: T.fileUse });
  for (let attempt = 1; attempt <= 2; attempt++) {
    action.focus();
    await userEvent.keyboard("{Enter}");
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveFocus();
    expect(warning).toHaveAttribute("tabindex", "-1");
    expect(r.restore).toHaveBeenCalledTimes(attempt);
    expect(action).toBeEnabled();
  }
});

it("leaves focus on the file disclosure if a transfer save fails late", async () => {
  let reject!: (error: Error) => void;
  r.restore.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  view();
  await choose();
  const action = await screen.findByRole("button", { name: T.fileUse });
  action.focus();
  await userEvent.keyboard("{Enter}");
  const disclosure = screen.getByText(T.fileTitle);
  disclosure.focus();
  await act(async () => { reject(Error(T.otherTab)); });
  expect(await screen.findByRole("alert")).toHaveTextContent(T.otherTab);
  expect(disclosure).toHaveFocus();
});

it.each(["prepare", "browser"])("focuses the transfer download warning after a %s error", async stage => {
  r.attempt = file;
  if (stage === "prepare") r.exportFile.mockImplementationOnce(() => { throw Error("missing"); });
  else vi.mocked(FileSaver.saveAs).mockImplementationOnce(() => { throw Error("blocked"); });
  view();
  const action = screen.getByRole("button", { name: T.fileSave });
  action.focus();
  await userEvent.keyboard("{Enter}");
  const warning = await screen.findByRole("alert");
  expect(warning).toHaveFocus();
  expect(action).toHaveAccessibleDescription(expect.stringContaining(warning.textContent!));
  expect(r.attempt).toBe(file);
});

it("recovers keyboard focus dropped while the save button is disabled", async () => {
  let reject!: (error: Error) => void;
  r.restore.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  view();
  await choose();
  const action = await screen.findByRole("button", { name: T.fileUse });
  action.focus();
  await userEvent.keyboard("{Enter}");
  expect(action).toBeDisabled();
  // jsdom ignores blur() on a disabled control. Remove a focused stand-in
  // to reproduce the browser dropping focus on the document body.
  const transient = document.body.appendChild(document.createElement("button"));
  transient.focus();
  transient.remove();
  expect(document.body).toHaveFocus();
  await act(async () => { reject(Error(T.otherTab)); });
  expect(await screen.findByRole("alert")).toHaveFocus();
});

it("focuses the warning for repeated stale exports and leaves a successful retry on the action", async () => {
  r.attempt = file;
  const changed = encodeDepositRecovery({ ...file, units: "99" }, config);
  r.exportFile.mockReturnValueOnce(changed).mockReturnValueOnce(changed);
  view();
  const action = screen.getByRole("button", { name: T.fileSave });
  action.focus();
  for (let attempt = 0; attempt < 2; attempt++) {
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(action).toHaveFocus();
  }
  expect(FileSaver.saveAs).not.toHaveBeenCalled();
  await userEvent.keyboard("{Enter}");
  expect(action).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(FileSaver.saveAs).toHaveBeenCalledOnce();
});
