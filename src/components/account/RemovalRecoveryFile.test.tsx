import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveAs } from "file-saver";
import { VenueError } from "@/venue/errors";
import { venueConfig } from "@/config/venue";
import { createDeviceRemoval, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { encodeRemovalRecovery, RECOVERY_FILE_MAX_BYTES } from "@/lib/account/removalRecoveryFile";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { RemovalRecoveryFile } from "./RemovalRecoveryFile";
import { DeviceRemovalStatus } from "./DeviceRemovalStatus";

const state = vi.hoisted(() => ({ main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`,
  controller: undefined as unknown as ReturnType<typeof createDeviceRemoval>, read: vi.fn(), prepare: vi.fn(),
  forget: vi.fn(), reset: vi.fn(), records: new Map<string, string>() }));
vi.mock("file-saver", () => { const saveAs = vi.fn(); return { saveAs, default: { saveAs } }; });
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({
  deviceRemoval: () => state.controller, forget: state.forget,
}) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy }, onUserResetTradingAddress: state.reset,
}) }));
const config = venueConfig.ok ? venueConfig.config : (() => { throw new Error("test env required"); })();
const pending = (): RemovalAttempt => ({ version: 1, main: state.main, proxy: state.proxy,
  hash: `0x${"ab".repeat(32)}`, beforeBlock: "1000", createdAt: 1, state: "pending", observedBlock: null });
const text = () => encodeRemovalRecovery(pending(), config);
const file = (contents = text()) => new File([contents], "request.json", { type: "application/json" });
function Panel() {
  const recovery = useDeviceRemovalRecovery(state.main);
  return <><DeviceRemovalStatus recovery={recovery} /><RemovalRecoveryFile key={state.main} main={state.main} recovery={recovery} /></>;
}
function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><Panel /></QueryClientProvider>;
  const view = render(ui()); return { ...view, redraw: () => view.rerender(ui()) };
}
const choose = async (f = file()) => {
  await userEvent.click(await screen.findByText(T.fileTitle));
  const input = screen.getByLabelText(T.fileChoose);
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.upload(input, f);
};
beforeEach(() => {
  vi.resetAllMocks(); state.records.clear(); state.main = `0x${"11".repeat(32)}`;
  state.read.mockResolvedValue({ block: "1001", linked: false, receipt: null });
  state.controller = createDeviceRemoval({ main: state.main, config,
    storage: { getItem: (key) => state.records.get(key) ?? null,
      setItem: (key, value) => { state.records.set(key, value); }, removeItem: (key) => { state.records.delete(key); },
      length: 0, key: () => null, clear: () => state.records.clear() },
    lock: async (_key, run) => run(), read: state.read, prepare: state.prepare,
  });
});
describe("recovery download guidance", () => {
  it("names the public request file and asks the user to check downloads", async () => {
    await state.controller.restore(text());
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    expect.soft(save).toHaveTextContent(/download request file/i);
    await userEvent.click(save);
    const notice = await screen.findByText(T.fileDownload);
    expect(notice).toHaveTextContent(/check.*downloads.*request file/i);
    expect(notice).not.toHaveTextContent(/file saved/i);
    expect(saveAs).toHaveBeenCalledOnce();
  });

  it("keeps a browser handoff error uncertain and private before retry", async () => {
    await state.controller.restore(text());
    vi.mocked(saveAs).mockImplementationOnce(() => { throw new Error("private browser detail"); });
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.fileSave }));
    const warning = await screen.findByRole("alert");
    expect(warning).not.toHaveTextContent(/did not start|private browser detail/i);
    expect(warning).toHaveTextContent(/check.*downloads.*before/i);
    expect(screen.queryByText(T.fileDownload)).toBeNull();
    expect(state.controller.read()?.state).toBe("pending");
  });

  it("keeps invalid export data out of the browser and clears earlier feedback", async () => {
    await state.controller.restore(text());
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    await userEvent.click(save);
    await screen.findByText(T.fileDownload);
    vi.spyOn(state.controller, "exportFile").mockReturnValueOnce("private invalid data");
    await userEvent.click(save);
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent(/reload.*check.*request/i);
    expect(warning).not.toHaveTextContent(/private invalid data/i);
    expect(warning).toHaveFocus();
    expect(save).toHaveAccessibleDescription(expect.stringContaining(warning.textContent!));
    expect(screen.queryByText(T.fileDownload)).toBeNull();
    expect(saveAs).toHaveBeenCalledOnce();
  });

  it.each([
    { proxy: "0x" + "44".repeat(32) },
    { beforeBlock: "900" },
    { createdAt: 42 },
  ])("refuses a changed saved request even when the hash is unchanged (%#)", async change => {
    await state.controller.restore(text());
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    const [key, record] = [...state.records.entries()][0];
    state.records.set(key, JSON.stringify({ ...JSON.parse(record), ...change }));
    await userEvent.click(save);
    expect(saveAs).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.filePrepareFailed);
    expect(state.prepare).not.toHaveBeenCalled();
  });

  it("distinguishes a missing saved request before browser handoff", async () => {
    await state.controller.restore(text());
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    state.records.clear();
    await userEvent.click(save);
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent(/reload.*check.*request/i);
    expect(saveAs).not.toHaveBeenCalled();
    expect(state.prepare).not.toHaveBeenCalled();
  });
});

describe("recovery file access", () => {
  it("describes the picker and review action before importing", async () => {
    open(); await choose();
    const use = await screen.findByRole("button", { name: T.fileUse });
    const picker = screen.getByLabelText(T.fileChoose);
    expect(picker).toHaveAccessibleDescription(expect.stringContaining(T.fileHelp));
    expect(picker).toHaveAccessibleDescription(expect.stringContaining(T.filePublic));
    expect(use).toHaveAccessibleDescription(expect.stringContaining(T.fileReview));
    expect(use).toHaveAccessibleDescription(expect.stringContaining(T.fileBlocks));
    expect(state.records.size).toBe(0);
  });

  it("returns to the picker after keyboard cancellation", async () => {
    open(); await choose();
    const cancel = await screen.findByRole("button", { name: T.fileCancel });
    cancel.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByLabelText(T.fileChoose)).toHaveFocus();
    expect(screen.queryByRole("button", { name: T.fileUse })).toBeNull();
    expect(state.read).not.toHaveBeenCalled();
  });

  it("links an invalid file warning to the picker", async () => {
    open(); await choose(file("invalid"));
    await screen.findByText(T.fileInvalid);
    const picker = screen.getByLabelText(T.fileChoose);
    expect(picker).toHaveAttribute("aria-invalid", "true");
    expect(picker).toHaveAccessibleDescription(expect.stringContaining(T.fileInvalid));
    expect(state.records.size).toBe(0);
  });

  it("gives import controls touch targets", async () => {
    open(); await choose();
    const use = await screen.findByRole("button", { name: T.fileUse });
    for (const control of [screen.getByText(T.fileTitle), screen.getByLabelText(T.fileChoose),
      use, screen.getByRole("button", { name: T.fileCancel })]) {
      expect(control).toHaveClass("min-h-[44px]");
    }
  });

  it("keeps focus on the disclosure when a delayed storage error arrives", async () => {
    let fail!: (reason: Error) => void;
    vi.spyOn(state.controller, "restore").mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    open(); await choose();
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    await screen.findByText(T.fileSaving);
    const summary = screen.getByText(T.fileTitle);
    summary.focus();
    await act(async () => fail(new Error("quota")));
    await screen.findByText(T.fileStoreFailed);
    expect(summary).toHaveFocus();
    expect(state.read).not.toHaveBeenCalled();
  });

  it("describes storage errors on the review action without marking the file invalid", async () => {
    open(); await choose();
    vi.spyOn(state.records, "set").mockImplementation(() => { throw new Error("quota"); });
    const use = await screen.findByRole("button", { name: T.fileUse });
    await userEvent.click(use);
    expect(await screen.findByText(T.fileStoreFailed)).toHaveFocus();
    expect(use).toHaveAccessibleDescription(expect.stringContaining(T.fileStoreFailed));
    expect(screen.getByLabelText(T.fileChoose)).not.toHaveAttribute("aria-invalid", "true");
    expect(state.read).not.toHaveBeenCalled();
  });

  it("refocuses a repeated download failure and clears it after retry", async () => {
    await state.controller.restore(text());
    const fail = () => { throw new Error("blocked"); };
    vi.mocked(saveAs).mockImplementationOnce(fail).mockImplementationOnce(fail);
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    expect(save).toHaveAccessibleDescription(expect.stringContaining(T.filePublic));
    await userEvent.click(save);
    await userEvent.click(save);
    expect(screen.getByText(T.fileDownloadFailed)).toHaveFocus();
    await userEvent.click(save);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(save).toHaveAccessibleDescription(expect.stringContaining(T.fileDownload));
  });

  it("drops a download warning when the saved request is cleared in another tab", async () => {
    await state.controller.restore(text());
    vi.mocked(saveAs).mockImplementationOnce(() => { throw new Error("blocked"); });
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.fileSave }));
    await screen.findByText(T.fileDownloadFailed);
    state.records.clear();
    act(() => { window.dispatchEvent(new Event("storage")); });
    await screen.findByLabelText(T.fileChoose);
    expect(screen.queryByText(T.fileDownloadFailed)).toBeNull();
  });

  it("links a failed download to the save action and focuses the warning", async () => {
    await state.controller.restore(text());
    vi.mocked(saveAs).mockImplementationOnce(() => { throw new Error("blocked"); });
    open();
    const save = await screen.findByRole("button", { name: T.fileSave });
    await userEvent.click(save);
    expect(await screen.findByText(T.fileDownloadFailed)).toHaveFocus();
    expect(save).toHaveAccessibleDescription(expect.stringContaining(T.fileDownloadFailed));
    expect(save).toHaveClass("min-h-[44px]");
  });
});

describe("portable request files with the real recovery hook and journal", () => {
  it("previews public details, then explicitly restores pending and checks without signing", async () => {
    open(); await choose();
    expect(await screen.findByRole("button", { name: T.fileUse })).toBeEnabled();
    expect(screen.getByText(pending().hash)).toBeInTheDocument();
    expect(screen.getByText(T.filePublic)).toBeInTheDocument();
    expect(screen.getByText(T.fileBlocks)).toBeInTheDocument();
    expect(state.records.size).toBe(0); expect(state.read).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: T.fileUse }));
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    await waitFor(() => expect(state.read).toHaveBeenCalledTimes(1));
    expect(state.controller.read()).toMatchObject({ state: "pending", observedBlock: null });
    expect(state.prepare).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled();
    expect(screen.queryByText(T.confirmed)).not.toBeInTheDocument();
  });
  it("can finish only from a fresh node result after importing", async () => {
    state.read.mockResolvedValue({ block: "1001", linked: false, receipt: "success" });
    open(); await choose(); await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByText(T.confirmed)).toBeInTheDocument();
    expect(state.reset).toHaveBeenCalledTimes(1); expect(state.prepare).not.toHaveBeenCalled();
  });
  it.each([
    ["wallet", () => ({ ...JSON.parse(text()), main: `0x${"44".repeat(32)}` }), T.fileWallet],
    ["chain", () => ({ ...JSON.parse(text()), genesisHash: `0x${"55".repeat(32)}` }), T.fileNetwork],
    ["venue", () => ({ ...JSON.parse(text()), venueId: config.venueId + 1 }), T.fileNetwork],
    ["claimed success", () => ({ ...JSON.parse(text()), state: "confirmed" }), T.fileInvalid],
    ["key backup", () => ({ encoded: "secret", encoding: { type: "scrypt" } }), T.fileInvalid],
  ])("rejects %s before saving or checking", async (_name, contents, message) => {
    open(); await choose(file(JSON.stringify(contents())));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument();
    expect(state.records.size).toBe(0); expect(state.read).not.toHaveBeenCalled();
  });
  it("rejects oversized files before reading them", async () => {
    const read = vi.spyOn(FileReader.prototype, "readAsText"); open();
    await choose(file("x".repeat(RECOVERY_FILE_MAX_BYTES + 1)));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileTooLarge);
    expect(read).not.toHaveBeenCalled(); expect(state.records.size).toBe(0);
  });
  it("does not display unexpected reader diagnostics in a file warning", async () => {
    const read = vi.spyOn(FileReader.prototype, "readAsText").mockImplementationOnce(() => {
      throw new VenueError({ kind: "invalid", message: "private reader details" });
    });
    try {
      open(); await choose();
      expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
      expect(state.records.size).toBe(0);
    } finally { read.mockRestore(); }
  });

  it("keeps an unexpected storage reply private and preserves the preview", async () => {
    vi.spyOn(state.controller, "restore").mockRejectedValueOnce(new VenueError({ kind: "invalid", message: T.confirmed }));
    open(); await choose();
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileStoreFailed);
    expect(screen.getByRole("button", { name: T.fileUse })).toBeEnabled();
    expect(state.read).not.toHaveBeenCalled();
  });

  it("keeps an imported request pending without displaying node diagnostics", async () => {
    state.read.mockRejectedValue(new VenueError({ kind: "network", message: "private node details" }));
    open(); await choose();
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.checkFailed);
    expect(screen.queryByText("private node details")).toBeNull();
    expect(state.controller.read()?.state).toBe("pending");
    expect(state.prepare).not.toHaveBeenCalled();
  });

  it("keeps a stale observation remedy for a restored request", async () => {
    state.read.mockResolvedValue({ block: "999", linked: true });
    open(); await choose();
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.stale);
    expect(state.controller.read()?.state).toBe("pending");
    expect(state.prepare).not.toHaveBeenCalled();
  });

  it("retains an imported request after the node fails and offers a later check", async () => {
    state.read.mockRejectedValue(new Error("offline")); open(); await choose();
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByText(T.checkFailed)).toBeInTheDocument();
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: T.check })).toBeEnabled();
    expect(state.controller.read()?.state).toBe("pending");
    expect(screen.queryByText(T.fileStoreFailed)).not.toBeInTheDocument();
  });
  it("downloads only public fields and never replaces an existing request", async () => {
    await state.controller.restore(text()); open();
    await userEvent.click(await screen.findByRole("button", { name: T.fileSave }));
    expect(await screen.findByText(T.fileDownload)).toBeInTheDocument();
    const [blob, name] = vi.mocked(saveAs).mock.calls[0];
    expect(name).toBe("removal-request-abababababab.json");
    const saved = await new Promise<string>((resolve) => { const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob as Blob); });
    expect(JSON.parse(saved)).toEqual(JSON.parse(text()));
    expect(screen.queryByLabelText(T.fileChoose)).not.toBeInTheDocument();
    expect(state.read).not.toHaveBeenCalled();
  });
  it("reports a failed download without claiming a file was saved", async () => {
    await state.controller.restore(text()); vi.mocked(saveAs).mockImplementation(() => { throw new Error("blocked"); });
    open(); await userEvent.click(await screen.findByRole("button", { name: T.fileSave }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileDownloadFailed);
    expect(screen.queryByText(T.fileDownload)).not.toBeInTheDocument();
  });
  it("keeps the preview and reports a storage failure without starting a node check", async () => {
    open(); await choose();
    vi.spyOn(state.records, "set").mockImplementation(() => { throw new Error("quota"); });
    await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileStoreFailed);
    expect(screen.getByRole("button", { name: T.fileUse })).toBeEnabled();
    expect(state.read).not.toHaveBeenCalled(); expect(state.records.size).toBe(0);
  });
  it("can stop the first imported search while preserving its pending record", async () => {
    state.read.mockImplementation((_proxy, _request, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    open(); await choose(); await userEvent.click(await screen.findByRole("button", { name: T.fileUse }));
    await userEvent.click(await screen.findByRole("button", { name: T.historyStop }));
    expect(await screen.findByText(T.historyStopped)).toBeInTheDocument();
    expect(state.controller.read()?.state).toBe("pending");
    expect(state.prepare).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled();
  });
  it("ignores a late file read after a wallet switch", async () => {
    let reader!: FileReader;
    vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function () { reader = this; });
    const view = open(); await choose(); expect(screen.getByText(T.fileReading)).toBeInTheDocument();
    const contents = text(); state.main = `0x${"44".repeat(32)}`; view.redraw();
    await act(async () => { Object.defineProperty(reader, "result", { value: contents }); reader.onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>); });
    expect(screen.queryByRole("button", { name: T.fileUse })).not.toBeInTheDocument();
    expect(screen.queryByText(pending().hash)).not.toBeInTheDocument();
    expect(state.records.size).toBe(0);
  });
  it("keeps the newer preview when an older file finishes reading last", async () => {
    const readers: FileReader[] = [];
    vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function () { readers.push(this); });
    open(); await choose();
    await userEvent.upload(screen.getByLabelText(T.fileChoose), file());
    const newer = JSON.stringify({ ...JSON.parse(text()), hash: `0x${"cd".repeat(32)}` });
    await act(async () => { Object.defineProperty(readers[1], "result", { value: newer }); readers[1].onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>); });
    expect(screen.getByText(`0x${"cd".repeat(32)}`)).toBeInTheDocument();
    await act(async () => { Object.defineProperty(readers[0], "result", { value: text() }); readers[0].onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>); });
    expect(screen.queryByText(pending().hash)).not.toBeInTheDocument();
    expect(screen.getByText(`0x${"cd".repeat(32)}`)).toBeInTheDocument();
  });
  it("reports a file read error and allows choosing the file again", async () => {
    vi.spyOn(FileReader.prototype, "readAsText").mockImplementationOnce(function () { this.onerror?.(new ProgressEvent("error") as ProgressEvent<FileReader>); });
    open(); await choose();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.fileReadFailed);
    await userEvent.upload(screen.getByLabelText(T.fileChoose), file());
    expect(await screen.findByRole("button", { name: T.fileUse })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
