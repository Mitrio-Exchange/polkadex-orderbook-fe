import { TERMS } from "@/copy/terms";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import type { ReactNode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TradingAccounts } from "./TradingAccounts";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import { refreshAccounts } from "@orderbook/core/hooks/venueQueries";
import { ss58 } from "@/venue/codec";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import { KEY_LOCK as K } from "@/copy/keyLock";
import type { RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DEVICE_REMOVAL_EVENT } from "@/lib/account/deviceRemoval";
import { VenueError } from "@/venue/errors";
import { REMOVAL_FEE_MAX_AGE_MS } from "@/lib/account/removalFee";
import { venueConfig } from "@/config/venue";
import { encodeRemovalRecovery } from "@/lib/account/removalRecoveryFile";
import FileSaver from "file-saver";

const { state } = vi.hoisted(() => ({ state: {
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`,
  removeHere: undefined as undefined | ((address: string) => Promise<void>),
  restoreHere: undefined as undefined | ((input: { file: unknown; password: string }) => Promise<void>),
  walletReady: true, storedAddresses: undefined as string[] | undefined,
  local: [] as { address: string }[], read: vi.fn(), sign: vi.fn(), remove: vi.fn(), setup: vi.fn(),
  removal: null as RemovalAttempt | null, export: vi.fn(), requestExport: vi.fn(), success: vi.fn(), pair: { isLocked: false } as { isLocked: boolean; meta?: unknown; unlock?: (secret: string) => void } | undefined, estimate: vi.fn(),
} }));
vi.mock("file-saver", () => ({ default: { saveAs: vi.fn() } }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({
  wallet: { sign: state.sign, getPair: () => state.pair }, isReady: state.walletReady,
  localAddresses: state.storedAddresses ?? state.local.map(account => account.address),
}) }));
const { openPasskey } = vi.hoisted(() => ({ openPasskey: vi.fn() }));
vi.mock("@/lib/account/passkey", async (original) => ({ ...await original<object>(), openPasskey }));
vi.mock("sonner", () => ({ toast: { success: state.success, error: vi.fn() } }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({
  onRemoveTradingAccountFromDevice: state.removeHere, onImportFromFile: state.restoreHere,
  proxiesAccounts: [], localTradingAccounts: state.local, onRemoveTradingAccountFromChain: state.remove, onExportTradeAccount: state.export,
}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({ useOrderbookService: () => ({ assets: [] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: state.setup }) }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ deviceAccess: (main: string) => state.read(main),
  deviceRemoval: () => ({ read: () => state.removal, exportFile: state.requestExport }), removalFee: (main: string, proxy: string) => state.estimate(main, proxy),
}) }));
vi.mock("./_shared", () => ({ Page: ({ children }: { children: ReactNode }) => <main>{children}</main>, PageTitle: ({ title }: { title: string }) => <h1>{title}</h1>, ConnectGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
const snapshot = () => ({ main: state.main, block: "1000", maxProxies: 7, dailyWindow: "7200", devices: [{ address: state.proxy, scope: null }] });
const open = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><MemoryRouter><TradingAccounts /></MemoryRouter></QueryClientProvider>;
  const view = render(ui());
  return { ...view, client, redraw: () => view.rerender(ui()) };
};
beforeEach(() => {
  vi.clearAllMocks();
  state.main = `0x${"11".repeat(32)}`;
  state.removeHere = undefined;
  state.restoreHere = undefined;
  state.walletReady = true;
  state.storedAddresses = undefined;
  state.local = [];
  state.pair = { isLocked: false };
  state.removal = null;
  state.export.mockReset();
  state.remove.mockReset();
  state.read.mockImplementation(async () => snapshot());
  state.estimate.mockReset().mockImplementation(async (main, proxy) => ({
    main, proxy, fee: "1", symbol: "UNIT", decimals: 12, quotedAt: Date.now(),
  }));
});
afterEach(() => vi.restoreAllMocks());

describe("linked keys page with its real query hook", () => {
  it("matches the device navigation title", () => {
    open();
    expect(screen.getByRole("heading", { name: TERMS.thisDevice })).toBeVisible();
  });

  it("uses the same device key label for an unnamed linked key", async () => {
    open();
    expect(await screen.findByText(/^Device key$/i)).toHaveTextContent(S.deviceKey);
    expect(screen.queryByText("Trading account")).toBeNull();
  });

  it("keeps public request downloads available when the node is offline and no key is local", async () => {
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`,
      beforeBlock: "1000", createdAt: 1, observedBlock: null, state: "pending" };
    if (!venueConfig.ok) throw new Error("test env required");
    state.requestExport.mockReturnValue(encodeRemovalRecovery(state.removal, venueConfig.config));
    state.read.mockRejectedValue(new Error("offline")); open();
    expect(await screen.findByText(T.failed)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: R.fileSave }));
    expect(FileSaver.saveAs).toHaveBeenCalledTimes(1);
    expect(screen.getByText(R.fileDownload)).toBeInTheDocument();
    expect(state.sign).not.toHaveBeenCalled(); expect(state.remove).not.toHaveBeenCalled();
  });
  it("shows the removal fee before opening the wallet", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    const review = within(screen.getByRole("group", { name: "Remove from the exchange" }));
    expect(await review.findByText("0.000000000001 UNIT")).toBeInTheDocument();
    expect(state.estimate).toHaveBeenCalledWith(state.main, state.proxy);
    expect(state.remove).not.toHaveBeenCalled();
    expect(review.getByRole("textbox")).toHaveAttribute("placeholder", R.removeWord);
    expect(review.getByRole("button", { name: T.removeExchange })).toHaveClass("bg-failure");
    // Case does not matter; the word does.
    await userEvent.type(review.getByRole("textbox"), " Remove ");
    await userEvent.click(review.getByRole("button", { name: "Remove from the exchange" }));
    expect(state.remove).toHaveBeenCalledWith(expect.objectContaining({ review: expect.objectContaining({ fee: "1", main: state.main, proxy: state.proxy }) }));
  });
  it("blocks removal during a fee lookup and a failed refresh, then lets the user retry", async () => {
    let finish!: (quote: unknown) => void;
    state.estimate.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    const review = within(screen.getByRole("group", { name: "Remove from the exchange" }));
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    expect(review.getByText(R.feeLoading)).toBeInTheDocument();
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeDisabled();
    await act(async () => { finish({ fee: "1", symbol: "UNIT", decimals: 12, tokenSource: "settings", quotedAt: Date.now() }); });
    expect(await review.findByText("0.000000000001 UNIT")).toBeInTheDocument();
    expect(review.getByText(R.feeSettings)).toBeInTheDocument();
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeEnabled();
    state.estimate.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(review.getByRole("button", { name: R.feeRefresh }));
    expect(await review.findByText(R.feeFailed)).toBeInTheDocument();
    expect(review.queryByText("0.000000000001 UNIT")).not.toBeInTheDocument();
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeDisabled();
    await userEvent.click(review.getByRole("button", { name: R.feeRefresh }));
    expect(await review.findByText("0.000000000001 UNIT")).toBeInTheDocument();
    expect(review.getByRole("textbox")).toHaveValue("");
    expect(state.remove).not.toHaveBeenCalled();
  });
  it.each([REMOVAL_FEE_MAX_AGE_MS, -1])("expires the review when the clock moves by %i ms", async (change) => {
    const now = Date.now(); vi.spyOn(Date, "now").mockReturnValue(now);
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    const review = within(screen.getByRole("group", { name: "Remove from the exchange" }));
    expect(await review.findByText("0.000000000001 UNIT")).toBeInTheDocument();
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeEnabled();
    vi.mocked(Date.now).mockReturnValue(now + change);
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(await review.findByText(R.feeExpired)).toBeInTheDocument();
    expect(review.getByRole("textbox")).toHaveAccessibleDescription(expect.stringContaining(R.feeExpired));
    expect(review.queryByText("0.000000000001 UNIT")).not.toBeInTheDocument();
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeDisabled();
    expect(state.remove).not.toHaveBeenCalled();
  });
  it("requires a fresh review after the pre-sign check rejects a changed fee", async () => {
    state.remove.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "removal_fee_review", message: R.feeChanged }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    const review = within(screen.getByRole("group", { name: "Remove from the exchange" }));
    expect(await review.findByText("0.000000000001 UNIT")).toBeInTheDocument();
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    await userEvent.click(review.getByRole("button", { name: "Remove from the exchange" }));
    expect(await review.findByText(R.feeChanged)).toBeInTheDocument();
    expect(review.queryByText("0.000000000001 UNIT")).not.toBeInTheDocument();
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    expect(review.getByRole("button", { name: "Remove from the exchange" })).toBeDisabled();
    state.estimate.mockResolvedValueOnce({ fee: "2", symbol: "UNIT", decimals: 12, tokenSource: "node", quotedAt: Date.now() });
    await userEvent.click(review.getByRole("button", { name: R.feeRefresh }));
    expect(await review.findByText("0.000000000002 UNIT")).toBeInTheDocument();
    expect(review.getByText(R.feeNode)).toBeInTheDocument();
    expect(review.getByRole("textbox")).toHaveValue("");
    expect(state.remove).toHaveBeenCalledTimes(1);
  });
  it("never shows an old wallet's late fee under the newly selected wallet", async () => {
    let finish!: (quote: unknown) => void;
    state.estimate.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    expect(await screen.findByText(R.feeLoading)).toBeInTheDocument();
    state.main = `0x${"44".repeat(32)}`; view.redraw();
    await act(async () => { finish({ fee: "1", symbol: "UNIT", decimals: 12, quotedAt: Date.now() }); });
    expect(screen.queryByRole("group", { name: "Remove from the exchange" })).not.toBeInTheDocument();
    expect(screen.queryByText("0.000000000001 UNIT")).not.toBeInTheDocument();
    expect(state.remove).not.toHaveBeenCalled();
  });
  it("does not ask the network for a fee when removing only a local copy", async () => {
    state.local = [{ address: state.proxy }]; open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from this browser" }));
    expect(screen.queryByText(R.feeLoading)).not.toBeInTheDocument();
    expect(state.estimate).not.toHaveBeenCalled();
  });
  it("updates an open disclosure when a second key with the same ends appears and leaves", async () => {
    const { client } = open();
    const summary = await screen.findByText(T.details, { selector: "summary" });
    await userEvent.click(summary);
    const other = state.proxy.slice(0, 10) + "33".repeat(24) + state.proxy.slice(-8);
    state.read.mockResolvedValueOnce({ ...snapshot(), devices: [
      { address: other, scope: null }, { address: state.proxy, scope: null },
    ] });
    await act(async () => { await refreshAccounts(client); });
    await screen.findByText(T.slots("2", "7"));
    expect(summary).toHaveAccessibleName(T.details + " " + state.proxy);
    expect(summary.closest("details")).toHaveAttribute("open");
    await act(async () => { await refreshAccounts(client); });
    await screen.findByText(T.slots("1", "7"));
    expect(summary).toHaveAccessibleName(T.details + " 0x22222222…22222222");
    expect(summary).toHaveFocus();
    expect(state.sign).not.toHaveBeenCalled();
  });

  it("distinguishes linked keys with matching shortened addresses without clipping the label", async () => {
    const other = state.proxy.slice(0, 10) + "33".repeat(24) + state.proxy.slice(-8);
    state.read.mockResolvedValueOnce({ ...snapshot(), devices: [
      { address: state.proxy, scope: null }, { address: other, scope: null },
    ] });
    open();
    await screen.findByText(T.slots("2", "7"));
    const summaries = screen.getAllByText(T.details, { selector: "summary" });
    for (const [index, address] of [state.proxy, other].entries()) {
      expect(summaries[index]).toHaveAccessibleName(T.details + " " + address);
      expect(screen.getByText(address)).toHaveClass("break-all");
    }
  });

  it("identifies network details by linked key and opens only that key's limits", async () => {
    const other = "0x" + "33".repeat(32);
    state.read.mockResolvedValueOnce({ ...snapshot(), devices: [
      { address: state.proxy, scope: null }, { address: other, scope: null },
    ] });
    open();
    await screen.findByText(T.slots("2", "7"));
    const summaries = screen.getAllByText(T.details, { selector: "summary" });
    expect(summaries).toHaveLength(2);
    for (const address of [state.proxy, other]) {
      const key = address.slice(0, 10) + "…" + address.slice(-8);
      const label = screen.getByText(key);
      const summary = summaries.find(item => !!(label.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING));
      expect(summary).toHaveAccessibleName(T.details + " " + key);
    }
    const [first, second] = summaries;
    second.focus();
    await userEvent.click(second);
    expect(second.closest("details")).toHaveAttribute("open");
    expect(first.closest("details")).not.toHaveAttribute("open");
    expect(second).toHaveFocus();
    expect(state.sign).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("reads chain access without a local key or any wallet action", async () => {
    open();
    expect(await screen.findByText(T.slots("1", "7"))).toBeInTheDocument();
    expect(screen.getByText(T.elsewhere)).toBeInTheDocument();
    expect(screen.getByText(T.noCaps)).toBeInTheDocument();
    expect(state.read).toHaveBeenCalledWith(state.main);
    expect(state.sign).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /back up/i })).not.toBeInTheDocument();
  });
  it("offers a backup for local keys independently of their chain access", async () => {
    state.local = [{ address: state.proxy }, { address: `0x${"33".repeat(32)}` }];
    open();
    expect(await screen.findByText(T.here)).toBeInTheDocument();
    expect(screen.getByText(T.notLinked)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /back up/i })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Remove from the exchange" })).toHaveLength(1);
  });
  it("matches local and chain keys by bytes across address formats", async () => {
    state.local = [{ address: state.proxy }];
    state.read.mockResolvedValue({ ...snapshot(), devices: [{ address: ss58(state.proxy), scope: null }] });
    open();
    expect(await screen.findByText(T.here)).toBeInTheDocument();
    expect(screen.queryByText(T.notLinked)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /back up/i })).toHaveLength(1);
  });
  it("keeps local backup and restore tools reachable when the node fails", async () => {
    state.local = [{ address: state.proxy }];
    state.read.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(T.failed);
    expect(screen.getByText(T.chainUnknown)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /back up/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Use a backup file to restore a key" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Remove from the exchange" })).not.toBeInTheDocument();
  });
  it("shows loading, then a genuine empty result with a next step", async () => {
    let finish!: (value: unknown) => void;
    state.read.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    open();
    expect(screen.getByRole("status")).toHaveTextContent(T.loading);
    expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
    await act(async () => { finish({ ...snapshot(), devices: [] }); });
    expect(await screen.findByText(T.empty)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.setup }));
    expect(state.setup).toHaveBeenCalledWith(true);
    expect(screen.getByText(T.slots("0", "7"))).toBeInTheDocument();
  });
  it("hides failed and previously cached access until a successful retry", async () => {
    open();
    expect(await screen.findByText(T.noCaps)).toBeInTheDocument();
    state.read.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByRole("alert")).toHaveTextContent(T.failed);
    expect(screen.queryByText(T.noCaps)).not.toBeInTheDocument();
    expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
    expect(screen.queryByText(T.slots("1", "7"))).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.noCaps)).toBeInTheDocument();
  });
  it("does not show a late result for another wallet", async () => {
    const original = snapshot();
    let finish!: (value: unknown) => void;
    state.read.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = open();
    state.main = `0x${"44".repeat(32)}`;
    state.read.mockResolvedValue({ ...snapshot(), devices: [] });
    view.redraw();
    expect(await screen.findByText(T.empty)).toBeInTheDocument();
    await act(async () => { finish(original); });
    expect(screen.queryByText(T.noCaps)).not.toBeInTheDocument();
    expect(screen.getByText(T.empty)).toBeInTheDocument();
  });
  it("rereads access after a device is added or removed", async () => {
    const { client } = open();
    expect(await screen.findByText(T.noCaps)).toBeInTheDocument();
    state.read.mockResolvedValue({ ...snapshot(), devices: [] });
    await act(async () => { await refreshAccounts(client); });
    await waitFor(() => expect(screen.getByText(T.empty)).toBeInTheDocument());
  });
  it("closes a chain-removal prompt if a refresh no longer links that key", async () => {
    state.local = [{ address: state.proxy }];
    const { client } = open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    expect(screen.getByText(T.removeChain)).toBeInTheDocument();
    state.read.mockResolvedValue({ ...snapshot(), devices: [] });
    await act(async () => { await refreshAccounts(client); });
    expect(await screen.findByText(T.notLinked)).toBeInTheDocument();
    expect(screen.queryByText(T.removeChain)).not.toBeInTheDocument();
    expect(state.remove).not.toHaveBeenCalled();
  });
  it("shows saved uncertainty without a success toast and blocks another removal", async () => {
    state.local = [{ address: state.proxy }];
    state.remove.mockImplementation(async () => {
      state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`, createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "pending" };
      window.dispatchEvent(new Event(DEVICE_REMOVAL_EVENT));
      return state.removal;
    });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from the exchange" }));
    const review = within(screen.getByRole("group", { name: "Remove from the exchange" }));
    expect(review.getByText(R.confirm)).toBeInTheDocument();
    expect(review.getByText(state.main)).toBeInTheDocument();
    expect(review.getByText(state.proxy)).toBeInTheDocument();
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    await userEvent.click(review.getByRole("button", { name: "Remove from the exchange" }));
    expect(await screen.findByText(R.pending)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove from the exchange" })).toBeDisabled());
    expect(state.success).not.toHaveBeenCalled();
  });
  it("helps check linked keys after a refused removal without another signature", async () => {
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`,
      createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "failed" };
    open();
    const refusal = await screen.findByText(R.failed);
    expect(refusal).toHaveAttribute("role", "status");
    expect(refusal).toHaveTextContent(/refused/i);
    expect(refusal).toHaveTextContent(/check your linked keys/i);
    expect(screen.getByText(R.kept)).toBeVisible();
    expect(screen.queryByText(R.confirmed)).not.toBeInTheDocument();
    const refresh = await screen.findByRole("button", { name: T.refresh });
    const initialReads = state.read.mock.calls.length;
    await userEvent.click(refresh);
    await waitFor(() => expect(state.read.mock.calls.length).toBeGreaterThan(initialReads));
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.sign).not.toHaveBeenCalled();
  });
  it("keeps a refused removal distinct from a failed linked key lookup", async () => {
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`,
      createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "failed" };
    state.read.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByText(T.failed)).toBeVisible();
    expect(await screen.findByText(R.failed)).toHaveTextContent(/check your linked keys/i);
    expect(screen.getAllByText(/your key and backups were kept/i)).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByRole("button", { name: T.refresh })).toBeEnabled();
    expect(screen.getByText(R.failed)).toBeVisible();
    expect(screen.queryByText(R.pending)).not.toBeInTheDocument();
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.sign).not.toHaveBeenCalled();
  });
  it("keeps removal recovery visible even if the key list cannot load", async () => {
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`, createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "pending" };
    state.read.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByText(R.pending)).toBeInTheDocument();
    expect(await screen.findByText(T.failed)).toBeInTheDocument();
    expect(screen.queryByText(R.failed)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: R.check })).toBeEnabled();
  });
  it("keeps local backup export available while linked keys load without enabling removal", async () => {
    let finish!: (value: unknown) => void;
    state.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    state.local = [{ address: state.proxy }];
    open();
    expect(screen.getByText(T.loading)).toBeVisible();
    expect(screen.queryByRole("button", { name: T.removeExchange })).toBeNull();
    expect(screen.queryByRole("button", { name: T.removeHere })).toBeNull();
    const start = screen.getByRole("button", { name: /back up/i });
    await userEvent.click(start);
    const field = screen.getByLabelText(R.backupPassword);
    await userEvent.type(field, "my backup file phrase");
    await act(async () => finish(snapshot()));
    expect(await screen.findByText(T.noCaps)).toBeVisible();
    expect(field).toHaveFocus();
    expect(field).toHaveValue("my backup file phrase");
    expect(state.export).not.toHaveBeenCalled();
  });

  async function startBackupExport() {
    state.local = [{ address: state.proxy }];
    open();
    const start = await screen.findByRole("button", { name: /back up/i });
    await userEvent.click(start);
    return start;
  }

  it("identifies the key unlock password when a backup export is refused", async () => {
    state.export.mockImplementation(() => { throw new Error("Unable to decode using the supplied passphrase"); });
    await startBackupExport();
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    const unlock = screen.getByLabelText(R.unlockPassword);
    expect(unlock).toHaveFocus();
    expect(unlock).toHaveAccessibleDescription(R.unlockFailed);
    await userEvent.type(screen.getByLabelText(R.backupPassword), "x");
    expect(unlock).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/key password/i);
    await userEvent.type(unlock, "retry");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(state.export).toHaveBeenCalledOnce();
  });

  it("keeps both backup choices scalable through mismatch, correction and safe cancellation", async () => {
    const start = await startBackupExport();
    const password = screen.getByLabelText(R.backupPassword);
    const repeat = screen.getByLabelText(R.backupConfirm);
    const download = screen.getByRole("button", { name: R.downloadBackup });
    const cancel = screen.getByRole("button", { name: R.fileCancel });
    await userEvent.type(password, "sample backup phrase");
    await userEvent.click(download);
    expect(repeat).toHaveFocus();
    expect(repeat).toHaveAccessibleDescription(R.backupMismatch);
    await userEvent.type(repeat, "sample backup phrase");
    expect(screen.queryByRole("alert")).toBeNull();
    for (const action of [cancel, download]) {
      expect.soft(action).not.toHaveClass("text-[13px]");
      expect(action).toHaveClass("min-h-[44px]");
      expect(action).toBeEnabled();
    }
    await userEvent.click(cancel);
    expect(start).toHaveFocus();
    await userEvent.click(start);
    expect(screen.getByLabelText(R.backupPassword)).toHaveValue("");
    expect(screen.getByLabelText(R.backupConfirm)).toHaveValue("");
    expect(state.export).not.toHaveBeenCalled();
    expect(state.sign).not.toHaveBeenCalled();
  });

  it("uses checked backup export actions and distinguishes the two password tasks", async () => {
    const start = await startBackupExport();
    expect(start).toHaveTextContent(R.backUp);
    expect(screen.getByRole("button", { name: "Download backup" })).toHaveTextContent(R.downloadBackup);
    expect(screen.getByRole("button", { name: R.fileCancel })).toBeVisible();
    expect(screen.getByLabelText(R.backupPassword)).toHaveAccessibleName(/new.*password/i);
    expect(screen.getByLabelText(R.unlockPassword)).toHaveAccessibleName(/key/i);
  });

  it("gives a missing backup export key a remedy without starting a download", async () => {
    await startBackupExport();
    state.pair = undefined;
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(R.backupKeyMissing);
    expect(alert).toHaveTextContent(/browser/i);
    expect(alert).not.toHaveTextContent(/account/i);
    expect(state.export).not.toHaveBeenCalled();
    expect(state.success).not.toHaveBeenCalled();
  });

  it("directs a backup export failure to check the download before retrying", async () => {
    state.export.mockImplementation(() => { throw new Error("file writer failed"); });
    await startBackupExport();
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/check.*download/i);
    expect(alert).not.toHaveTextContent(/file writer failed/i);
    expect(state.success).not.toHaveBeenCalled();
  });

  it("returns backup export focus to the trigger on keyboard cancellation", async () => {
    const start = await startBackupExport();
    expect(screen.getByLabelText(R.unlockPassword)).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText(R.backupPassword)).toHaveAccessibleDescription(R.backupPasswordHelp);
    await userEvent.tab();
    expect(screen.getByLabelText(R.backupConfirm)).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Not now" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(start).toHaveFocus();
    expect(state.export).not.toHaveBeenCalled();
  });

  it("provides full backup export touch targets", async () => {
    const start = await startBackupExport();
    for (const control of [start, screen.getByLabelText(R.unlockPassword), screen.getByLabelText(R.backupPassword),
      screen.getByLabelText(R.backupConfirm), screen.getByRole("button", { name: "Not now" }),
      screen.getByRole("button", { name: "Download backup" })]) {
      expect(control).toHaveClass("min-h-[44px]");
    }
  });

  it("directs backup export focus to the first invalid field and clears stale errors", async () => {
    const start = await startBackupExport();
    const download = screen.getByRole("button", { name: "Download backup" });
    const password = screen.getByLabelText(R.backupPassword);
    const confirm = screen.getByLabelText(R.backupConfirm);
    await userEvent.click(download);
    expect(password).toHaveFocus();
    expect(password).toHaveAttribute("aria-invalid", "true");
    await userEvent.type(password, "my backup file phrase");
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(download);
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAccessibleDescription(R.backupMismatch);
    expect(state.export).not.toHaveBeenCalled();
    await userEvent.type(confirm, "my backup file phrase");
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(download);
    expect(state.export).toHaveBeenCalledOnce();
    expect(start).toHaveFocus();
  });

  it("restores backup export focus after a successful download request", async () => {
    const start = await startBackupExport();
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(state.success).toHaveBeenCalledWith(R.backupStarted);
    expect(start).toHaveFocus();
  });

  it("returns backup export focus to the correct key after switching", async () => {
    state.local = [{ address: state.proxy }, { address: "second" }];
    open();
    const [first, second] = await screen.findAllByRole("button", { name: /back up/i });
    await userEvent.click(first);
    await userEvent.type(screen.getByLabelText(R.backupPassword), "first key phrase");
    await userEvent.click(second);
    expect(screen.getByLabelText(R.backupPassword)).toHaveValue("");
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute("aria-expanded", "false");
  });

  it("focuses repeated backup export errors without exposing wallet details", async () => {
    state.export.mockImplementation(() => { throw new Error("private detail"); });
    await startBackupExport();
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    for (let attempt = 0; attempt < 2; attempt++) {
      await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
      expect(screen.getByRole("alert")).toHaveFocus();
      expect(screen.getByRole("alert")).toHaveTextContent(R.backupFailed);
      expect(screen.queryByText(/private detail/)).toBeNull();
    }
    expect(state.success).not.toHaveBeenCalled();
  });

  it("links backup export unlock help and clears a failed attempt when edited", async () => {
    state.export.mockImplementation(() => { throw new Error("failed"); });
    await startBackupExport();
    const unlock = screen.getByLabelText(R.unlockPassword);
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupFailed);
    await userEvent.type(unlock, "changed");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(unlock).toHaveAccessibleDescription(R.unlockHelp);
    expect(state.export).toHaveBeenCalledOnce();
  });

  it("shows an export failure in the backup form without a success toast", async () => {
    state.local = [{ address: state.proxy }];
    state.export.mockImplementation(() => { throw new Error("file writer failed"); });
    open();
    await userEvent.click(await screen.findByRole("button", { name: /back up/i }));
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "my backup file phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupFailed);
    expect(state.success).not.toHaveBeenCalled();
    state.export.mockImplementation(() => undefined);
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(state.success).toHaveBeenCalledWith(R.backupStarted);
  });
  it("requires matching backup passwords before calling the export provider", async () => {
    state.local = [{ address: state.proxy }];
    open();
    await userEvent.click(await screen.findByRole("button", { name: /back up/i }));
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupPasswordHelp);
    expect.soft(screen.getByRole("alert")).toHaveClass("text-text", "border-l-2", "border-attention/45");
    expect.soft(screen.getByRole("alert")).not.toHaveClass("text-failure");
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "a different phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupMismatch);
    expect(screen.getByRole("alert")).toHaveClass("text-failure");
    expect(state.export).not.toHaveBeenCalled();
  });
});

it("tells the trader which backup file and password restore a key", async () => {
  open();
  await userEvent.click(await screen.findByRole("button", { name: "Use a backup file to restore a key" }));
  expect(screen.getByText(R.restoreHelp)).toBeVisible();
  expect(screen.getByText(R.filePasswordHint)).toBeVisible();
});

describe("exchange removal feedback", () => {
  async function begin() {
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.removeExchange }));
    return within(screen.getByRole("group", { name: T.removeExchange }));
  }

  it("keeps unfamiliar fee details out of the warning and accessible description", async () => {
    state.estimate.mockRejectedValueOnce(new VenueError({ kind: "invalid", message: "internal fee detail" }));
    const review = await begin();
    const warning = await review.findByRole("alert");
    expect(warning).toHaveTextContent(R.feeFailed);
    expect(review.getByRole("textbox")).not.toHaveAccessibleDescription(expect.stringContaining("internal fee detail"));
    expect(state.remove).not.toHaveBeenCalled();
  });

  it.each([
    [new Error(R.wrongWallet), R.wrongWallet],
    [new VenueError({ kind: "invalid", reason: "removal_fee_review", message: R.feeMismatch }), R.feeMismatch],
    [new VenueError({ kind: "invalid", reason: "removal_fee_review", message: "private fee detail" }), R.pending],
    [new VenueError({ kind: "network", message: R.notSent }), R.pending],
    [new VenueError({ kind: "network", message: R.wrongWallet }), R.pending],
    [new VenueError({ kind: "network", reason: "removal_fee_review", message: R.feeChanged }), R.pending],
    [new VenueError({ kind: "invalid", message: R.feeChanged }), R.pending],
    [new Error(R.notSent), R.pending],
  ] as const)("distinguishes checked remedies from untrusted claims (%#)", async (cause, expected) => {
    state.remove.mockRejectedValueOnce(cause);
    const review = await begin();
    await review.findByText("0.000000000001 UNIT");
    await userEvent.type(review.getByRole("textbox"), "REMOVE");
    await userEvent.click(review.getByRole("button", { name: T.removeExchange }));
    expect(await review.findByRole("alert")).toHaveTextContent(expected);
    expect(review.getByRole("textbox")).toHaveAccessibleDescription(expect.stringContaining(expected));
    expect(state.success).not.toHaveBeenCalled();
  });

  it("shows a checked fee mismatch before asking the wallet", async () => {
    state.estimate.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "removal_fee_review", message: R.feeMismatch }));
    const review = await begin();
    expect(await review.findByRole("alert")).toHaveTextContent(R.feeMismatch);
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("keeps the fee lookup remedy specific to the fee stage", async () => {
    state.estimate.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "removal_fee_review", message: R.notSent }));
    const review = await begin();
    expect(await review.findByRole("alert")).toHaveTextContent(R.feeFailed);
  });

  it.each([new Error("private wallet detail"), new VenueError({ kind: "invalid", message: "private wallet detail" }), null])(
    "keeps an unfamiliar request outcome uncertain and directs the trader to check status (%#)",
    async error => {
      state.remove.mockRejectedValueOnce(error);
      const review = await begin();
      await review.findByText("0.000000000001 UNIT");
      await userEvent.type(review.getByRole("textbox"), "REMOVE");
      const submit = review.getByRole("button", { name: T.removeExchange });
      await userEvent.click(submit);
      const warning = await review.findByRole("alert");
      expect(warning).not.toHaveTextContent("private wallet detail");
      expect(warning).toHaveTextContent(R.pending);
      expect(warning).toHaveFocus();
      expect(submit).toBeDisabled();
      expect(state.success).not.toHaveBeenCalled();
    }
  );
});

describe("exchange removal access", () => {
  async function begin() {
    open();
    const trigger = await screen.findByRole("button", { name: T.removeExchange });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const panel = screen.getByRole("group", { name: T.removeExchange });
    const review = within(panel);
    await review.findByText("0.000000000001 UNIT");
    return {
      trigger, panel,
      input: review.getByRole("textbox"),
      refresh: review.getByRole("button", { name: R.feeRefresh }),
      cancel: review.getByRole("button", { name: "Not now" }),
      confirm: review.getByRole("button", { name: T.removeExchange }),
    };
  }

  it("focuses the fee review before typing and announces its expanded state", async () => {
    const { trigger, panel, confirm } = await begin();
    expect(panel).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(confirm).toBeDisabled();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("connects the confirmation field to consequences and the current estimate", async () => {
    const { input } = await begin();
    expect(input).toHaveAccessibleDescription(expect.stringContaining(T.removeChain));
    expect(input).toHaveAccessibleDescription(expect.stringContaining("0.000000000001 UNIT"));
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.orders));
  });

  it("returns to the opener after cancelling without submitting a request", async () => {
    const { trigger, cancel } = await begin();
    cancel.focus();
    await userEvent.keyboard("{Enter}");
    expect(state.remove).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("replaces a stale fee with the refusal and focuses the warning before retry", async () => {
    state.remove.mockRejectedValueOnce(new VenueError({ kind: "invalid", reason: "removal_fee_review", message: R.feeChanged }));
    const { panel, input, confirm, refresh } = await begin();
    await userEvent.type(input, "REMOVE");
    await userEvent.click(confirm);
    const warning = await within(panel).findByRole("alert");
    expect(warning).toHaveFocus();
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.feeChanged));
    expect(input).not.toHaveAccessibleDescription(expect.stringContaining("0.000000000001 UNIT"));
    expect(confirm).toBeDisabled();
    state.estimate.mockResolvedValueOnce({ fee: "2", symbol: "UNIT", decimals: 12, tokenSource: "node", quotedAt: Date.now() });
    await userEvent.click(refresh);
    await within(panel).findByText("0.000000000002 UNIT");
    expect(input).toHaveAccessibleDescription(expect.stringContaining("0.000000000002 UNIT"));
    expect(input).not.toHaveAccessibleDescription(expect.stringContaining(R.feeChanged));
    expect(state.remove).toHaveBeenCalledOnce();
  });

  it("describes loading and failed estimates without moving focus away from typing", async () => {
    let reject!: (error: Error) => void;
    state.estimate.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    open();
    await userEvent.click(await screen.findByRole("button", { name: T.removeExchange }));
    const review = within(screen.getByRole("group", { name: T.removeExchange }));
    const input = review.getByRole("textbox");
    await userEvent.type(input, "REM");
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.feeLoading));
    await act(async () => reject(new Error("offline")));
    await review.findByText(R.feeFailed);
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.feeFailed));
    expect(input).toHaveFocus();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("returns to the key name when a pending request disables the opener", async () => {
    const { trigger, input, cancel } = await begin();
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`,
      beforeBlock: "1000", createdAt: 1, observedBlock: null, state: "pending" };
    act(() => { window.dispatchEvent(new Event(DEVICE_REMOVAL_EVENT)); });
    await waitFor(() => expect(trigger).toBeDisabled());
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.blocked));
    await userEvent.click(cancel);
    expect(screen.getByText(S.deviceKey)).toHaveFocus();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("gives every fee review action a touch target", async () => {
    const { trigger, refresh, input, cancel, confirm } = await begin();
    for (const control of [trigger, refresh, input, cancel, confirm]) {
      expect(control).toHaveClass("min-h-[44px]");
    }
  });
});

describe("local removal", () => {
  async function begin() {
    state.local = [{ address: state.proxy }];
    open();
    const trigger = await screen.findByRole("button", { name: T.removeHere });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const panel = within(screen.getByRole("group", { name: T.removeHere }));
    return {
      trigger,
      input: panel.getByRole("textbox"),
      cancel: panel.getByRole("button", { name: "Not now" }),
      confirm: panel.getByRole("button", { name: T.removeHere }),
    };
  }

  it("marks only the open key and returns to its own button", async () => {
    state.local = [{ address: state.proxy }, { address: "0x" + "33".repeat(32) }];
    open();
    const [first, second] = await screen.findAllByRole("button", { name: T.removeHere });
    await userEvent.click(second);
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveAttribute("aria-expanded", "false");
    const group = within(screen.getByRole("group", { name: T.removeHere }));
    expect(group.getByRole("textbox")).toHaveAccessibleDescription(T.removeLocal);
    await userEvent.click(group.getByRole("button", { name: "Not now" }));
    expect(second).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveFocus();
  });

  it("focuses the confirmation field and describes backup and disconnect consequences", async () => {
    const { input, confirm } = await begin();
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(T.removeLocal + " " + T.endLocal);
    expect(confirm).toBeDisabled();
  });

  it("returns focus to the opener after keyboard cancellation even with a complete word", async () => {
    state.removeHere = vi.fn();
    const { input, trigger, confirm, cancel } = await begin();
    await userEvent.type(input, "REMOVE");
    expect(confirm).toBeEnabled();
    await userEvent.tab();
    expect(cancel).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(state.removeHere).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: T.removeHere })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("provides touch targets for opening, typing, cancelling and confirming", async () => {
    const { trigger, input, cancel, confirm } = await begin();
    for (const control of [trigger, input, cancel, confirm]) {
      expect(control).toHaveClass("min-h-[44px]");
    }
  });

  it.each([new Error("private storage detail"), "unrecognized rejection"])(
    "keeps local removal failures private and explains how to check an uncertain result (%#)",
    async cause => {
      state.removeHere = vi.fn().mockRejectedValue(cause);
      const { input, confirm } = await begin();
      await userEvent.type(input, "REMOVE");
      await userEvent.click(confirm);
      expect(state.removeHere).toHaveBeenCalledWith(state.proxy);
      const alert = await screen.findByRole("alert");
      expect(alert).not.toHaveTextContent(/private storage detail|unrecognized rejection/);
      expect(alert).toHaveTextContent(/could not confirm|cannot confirm|couldn't confirm/i);
      expect(alert).toHaveTextContent(/reload.*check.*key/i);
      expect(alert).toHaveFocus();
      expect(input).toHaveValue("");
      expect(confirm).toBeDisabled();
      await userEvent.click(confirm);
      expect(state.removeHere).toHaveBeenCalledOnce();
      expect(state.success).not.toHaveBeenCalled();
      expect(state.remove).not.toHaveBeenCalled();
    }
  );

  it("describes local removal while waiting and names the key in one success notice", async () => {
    let finish!: () => void;
    state.removeHere = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const { input, confirm } = await begin();
    await userEvent.type(input, "REMOVE");
    await userEvent.click(confirm);
    expect(confirm).toBeDisabled();
    expect(state.success).not.toHaveBeenCalled();
    expect.soft(confirm).toHaveTextContent(/removing.*key.*browser/i);
    await act(async () => finish());
    expect(state.success).toHaveBeenCalledExactlyOnceWith("Key removed from this browser");
    expect(state.remove).not.toHaveBeenCalled();
  });

  it("focuses an unavailable tool warning after a failed confirmation", async () => {
    const { input, confirm } = await begin();
    await userEvent.type(input, "REMOVE");
    await userEvent.click(confirm);
    const failure = await screen.findByRole("alert");
    expect(failure).toHaveTextContent(R.removeUnavailable);
    expect(failure).toHaveFocus();
    expect(state.success).not.toHaveBeenCalled();
  });
});

it("keeps the local key when the browser removal tool is unavailable", async () => {
  state.local = [{ address: state.proxy }];
  open();
  await userEvent.click(await screen.findByRole("button", { name: "Remove from this browser" }));
  const group = within(screen.getByRole("group", { name: "Remove from this browser" }));
  expect(group.getByText("You use this key to trade. If you remove it, this browser will disconnect.")).toBeVisible();
  await userEvent.type(group.getByRole("textbox"), "REMOVE");
  await userEvent.click(group.getByRole("button", { name: "Remove from this browser" }));
  expect(await screen.findByText("The key could not be removed here. Reload the page and try again.")).toBeVisible();
  expect(state.success).not.toHaveBeenCalled();
});

it("keeps the backup form open when the restore tool is unavailable", async () => {
  open();
  await userEvent.click(await screen.findByRole("button", { name: "Use a backup file to restore a key" }));
  await restoreBackup();
  expect(await screen.findByText("The key could not be restored here. Reload the page and try again.")).toBeVisible();
  expect(state.success).not.toHaveBeenCalled();
});

async function restoreBackup() {
  const file = new File(["fixture"], "key.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => JSON.stringify({ address: "fixture", encoded: "fixture" }) });
  await userEvent.upload(screen.getByLabelText("Backup file"), file);
  await userEvent.click(screen.getByRole("button", { name: /^Restore (key|account)$/ }));
}

it("confirms the key was restored only after the backup tool finishes", async () => {
  let finish!: () => void;
  state.restoreHere = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  open();
  await userEvent.click(await screen.findByRole("button", { name: "Use a backup file to restore a key" }));
  await restoreBackup();
  expect(state.restoreHere).toHaveBeenCalledOnce();
  expect(state.success).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(state.success).toHaveBeenCalledWith("Key restored in this browser");
});

describe("choosing a key backup to restore", () => {
  const data = (address: string) => JSON.stringify({ address, encoded: "fixture" });
  const file = (name: string, read: () => Promise<string>) => {
    const backup = new File(["fixture"], name, { type: "application/json" });
    Object.defineProperty(backup, "text", { value: read });
    return backup;
  };
  const choose = (backup: File) => userEvent.upload(screen.getByLabelText(/^Backup file/), backup);
  const restore = () => screen.getByRole("button", { name: "Restore key" });
  async function show() {
    open();
    await userEvent.click(await screen.findByRole("button", { name: R.restore }));
  }

  it.each(["empty", "invalid", "unreadable"])("puts a single %s file error ahead of password entry", async kind => {
    state.restoreHere = vi.fn();
    await show();
    const input = screen.getByLabelText(R.restoreFile);
    const password = screen.getByLabelText(R.restorePassword);
    await choose(file("sample.json", async () => {
      if (kind === "unreadable") throw new Error("read failed");
      return kind === "empty" ? "" : "{";
    }));
    const error = await screen.findByRole("alert");
    expect.soft(input.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect.soft(error.compareDocumentPosition(password) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(input).toHaveAccessibleDescription(R.restoreHelp + " " + error.textContent);
    expect(password).toHaveAccessibleDescription(R.filePasswordHint);
    expect(restore()).toBeDisabled();
    await choose(file("sample.json", async () => data("new")));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(restore()).toBeEnabled();
    expect(state.restoreHere).not.toHaveBeenCalled();
  });

  it("keeps the restore actions distinct through explicit confirmation and a pending rejection", async () => {
    let refuse!: (error: Error) => void;
    state.restoreHere = vi.fn(() => new Promise<void>((_, reject) => { refuse = reject; }));
    await show();
    const password = screen.getByLabelText(R.restorePassword);
    const cancel = screen.getByRole("button", { name: R.fileCancel });
    expect(restore()).toBeDisabled();
    await choose(file("valid.json", async () => data("new")));
    await userEvent.type(password, "fixture");
    expect(state.restoreHere).not.toHaveBeenCalled();
    await userEvent.click(restore());
    for (const action of [cancel, restore()]) {
      expect.soft(action).toHaveClass("trade-focus", "min-h-[44px]");
      expect(action).toBeDisabled();
      await userEvent.click(action);
    }
    expect(screen.getByText(R.restoring)).toBeVisible();
    expect(state.restoreHere).toHaveBeenCalledOnce();
    expect(state.success).not.toHaveBeenCalled();
    await act(async () => refuse(new Error("Unable to decode using the supplied passphrase")));
    const error = await screen.findByRole("alert");
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(R.wrongFilePassword);
    expect(password.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText(R.restoreFile)).toHaveAccessibleDescription(R.restoreHelp);
    await userEvent.click(cancel);
    expect(screen.getByRole("button", { name: R.restore })).toHaveFocus();
    expect(state.restoreHere).toHaveBeenCalledOnce();
    expect(state.sign).not.toHaveBeenCalled();
  });

  it("distinguishes an existing file password from a new backup password", async () => {
    state.local = [{ address: state.proxy }];
    await show();
    await userEvent.click(await screen.findByRole("button", { name: /back up/i }));
    const existing = screen.getByLabelText(/password for the file you saved/i);
    const fresh = screen.getByLabelText(R.backupPassword);
    expect(existing).not.toBe(fresh);
    await userEvent.type(existing, "existing");
    expect(fresh).toHaveValue("");
    expect(state.export).not.toHaveBeenCalled();
  });

  it("uses checked restore labels and keeps password guidance visible while typing", async () => {
    await show();
    expect(screen.getByText("Backup file")).toHaveTextContent(R.restoreFile);
    expect(screen.getByRole("button", { name: R.fileCancel })).toBeVisible();
    const password = screen.getByLabelText(R.restorePassword);
    await userEvent.type(password, "typed");
    expect(screen.getByText(R.filePasswordHint)).toBeVisible();
    expect(password).toHaveAccessibleDescription(R.filePasswordHint);
    expect(screen.getByText(R.restoreHelp)).not.toHaveTextContent(/JSON/i);
  });

  it("announces checked restore progress until local completion", async () => {
    let finish!: () => void;
    state.restoreHere = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    await show();
    await choose(file("ready.json", async () => data("new")));
    await userEvent.click(restore());
    const progress = screen.getByRole("status");
    expect(progress).toHaveTextContent(R.restoring);
    expect(progress).toHaveTextContent(/restoring.*key/i);
    expect(state.success).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(progress).not.toBeInTheDocument();
    expect(state.success).toHaveBeenCalledWith(R.restoredHere);
  });

  it("starts backup restoration on the file and returns focus after cancellation", async () => {
    await show();
    const input = screen.getByLabelText(/^Backup file/);
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(R.restoreHelp);
    await userEvent.tab();
    expect(screen.getByLabelText(R.restorePassword)).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Not now" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: R.restore })).toHaveFocus();
    expect(state.success).not.toHaveBeenCalled();
  });

  it("gives backup restoration controls full touch targets", async () => {
    open();
    const start = await screen.findByRole("button", { name: R.restore });
    await userEvent.click(start);
    for (const control of [start, screen.getByLabelText(/^Backup file/), screen.getByLabelText(R.restorePassword),
      screen.getByRole("button", { name: "Not now" }), restore()]) {
      expect(control).toHaveClass("min-h-[44px]");
    }
  });

  it("links a backup restoration read error to the file control", async () => {
    await show();
    await choose(file("broken.json", async () => { throw new Error("read failed"); }));
    expect(await screen.findByRole("alert")).toHaveTextContent(R.cannotReadBackup);
    const input = screen.getByLabelText(/^Backup file/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(expect.stringContaining(R.cannotReadBackup));
    await choose(file("valid.json", async () => data("restored")));
    expect(input).not.toHaveAttribute("aria-invalid", "true");
  });

  it("returns backup restoration focus to a rejected password and clears its error on edit", async () => {
    state.restoreHere = vi.fn().mockRejectedValue(new Error("Unable to decode using the supplied passphrase"));
    await show();
    await choose(file("valid.json", async () => data("restored")));
    const password = screen.getByLabelText(R.restorePassword);
    await userEvent.type(password, "incorrect");
    await userEvent.click(restore());
    expect(await screen.findByRole("alert")).toHaveTextContent(R.wrongFilePassword);
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(R.wrongFilePassword);
    await userEvent.clear(password);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(state.restoreHere).toHaveBeenCalledOnce();
  });

  it("returns backup restoration focus to the trigger after success", async () => {
    state.restoreHere = vi.fn();
    await show();
    await choose(file("valid.json", async () => data("new")));
    await userEvent.click(restore());
    expect(await screen.findByRole("button", { name: R.restore })).toHaveFocus();
    expect(state.success).toHaveBeenCalledWith(R.restoredHere);
  });

  it("focuses an uncertain backup restoration result without blaming a field", async () => {
    state.restoreHere = vi.fn().mockRejectedValue(new Error("unknown"));
    await show();
    await choose(file("valid.json", async () => data("new")));
    await userEvent.click(restore());
    expect(await screen.findByRole("alert")).toHaveFocus();
    expect(screen.getByLabelText(/^Backup file/)).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(R.restorePassword)).not.toHaveAttribute("aria-invalid", "true");
    await userEvent.type(screen.getByLabelText(R.restorePassword), "edit");
    expect(screen.getByRole("alert")).toHaveTextContent(R.restoreUnknown);
  });

  it.each(["success", "failure"])("does not move focus away from another task on delayed backup restoration %s", async outcome => {
    let finish!: () => void;
    state.restoreHere = vi.fn(() => new Promise<void>((resolve, reject) => {
      finish = () => outcome === "success" ? resolve() : reject(new Error("Password required to decode encrypted data"));
    }));
    await show();
    await choose(file("valid.json", async () => data("new")));
    await userEvent.click(restore());
    const other = await screen.findByRole("button", { name: T.removeExchange });
    other.focus();
    await act(async () => finish());
    expect(other).toHaveFocus();
    if (outcome === "failure") expect(screen.getByLabelText(R.restorePassword)).toHaveAccessibleDescription(R.needsFilePassword);
  });

  it("keeps the same local restore form while the chain is loading, then checks access", async () => {
    let finish!: (value: unknown) => void;
    state.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    open();
    expect(screen.getByText(T.loading)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: R.restore }));
    await choose(file("local.json", async () => data("local")));
    await userEvent.type(screen.getByLabelText(R.restorePassword), "file password");
    expect(screen.queryByRole("button", { name: T.removeExchange })).not.toBeInTheDocument();
    await act(async () => finish(snapshot()));
    expect(await screen.findByText(T.noCaps)).toBeVisible();
    expect(screen.getByLabelText(R.restorePassword)).toHaveValue("file password");
    expect(restore()).toBeEnabled();
  });

  it("shows the file action and empty selection without changing the native input name", async () => {
    await show();
    const input = screen.getByLabelText(R.restoreFile);
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", "application/json,.json");
    expect(input).toHaveAccessibleName(R.restoreFile);
    expect(input).toHaveAccessibleDescription(R.restoreHelp);
    expect(screen.getByText("Choose file")).toBeVisible();
    expect(screen.getByText("No file selected")).toBeVisible();
    expect(restore()).toBeDisabled();
  });

  it("mirrors the current file during reads and ignores an older failure after replacement", async () => {
    state.restoreHere = vi.fn();
    await show();
    let fail!: () => void;
    const first = file("first.json", () => new Promise((_, reject) => { fail = () => reject(new Error()); }));
    const next = file("a  " + "b".repeat(96) + ".json", async () => data("replacement"));
    const shown = (item: File) => document.body.textContent!.includes(item.name);
    await choose(first);
    expect.soft(shown(first)).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent(R.readingBackup);
    expect(restore()).toBeDisabled();
    await choose(next);
    expect.soft(shown(first)).toBe(false);
    expect.soft(shown(next)).toBe(true);
    await act(async () => fail());
    expect.soft(shown(next)).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("No file selected")).toBeNull();
    expect(restore()).toBeEnabled();
    expect(state.restoreHere).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: R.fileCancel }));
    await userEvent.click(screen.getByRole("button", { name: R.restore }));
    expect(shown(next)).toBe(false);
    expect(screen.getByText("No file selected")).toBeVisible();
    expect(restore()).toBeDisabled();
  });

  it.each(["", "{"])("clears the displayed selection after a rejected replacement %#", async text => {
    state.restoreHere = vi.fn();
    await show();
    const first = file("original.json", async () => data("one"));
    const invalid = file("invalid.json", async () => text);
    await choose(first);
    expect(restore()).toBeEnabled();
    await choose(invalid);
    expect(document.body.textContent!.includes(first.name)).toBe(false);
    expect(document.body.textContent!.includes(invalid.name)).toBe(false);
    expect(screen.getByLabelText(R.restoreFile)).toHaveValue("");
    expect(screen.getByRole("alert")).toHaveTextContent(text ? R.invalidBackup : R.emptyBackup);
    expect(restore()).toBeDisabled();
    expect(state.restoreHere).not.toHaveBeenCalled();
    expect(screen.getByText("No file selected")).toBeVisible();
  });

  it("disables the previous backup and clears its password while reading its replacement", async () => {
    state.restoreHere = vi.fn();
    await show();
    await choose(file("first.json", async () => data("first")));
    await userEvent.type(screen.getByLabelText(R.restorePassword), "first file password");
    await choose(file("second.json", () => new Promise(() => {})));
    expect(restore()).toBeDisabled();
    expect(screen.getByLabelText(R.restorePassword)).toHaveValue("");
    await userEvent.click(restore());
    expect(state.restoreHere).not.toHaveBeenCalled();
  });

  it.each(["read", "error"] as const)("ignores a late %s from an older selection", async outcome => {
    state.restoreHere = vi.fn();
    let finish!: () => void;
    await show();
    await choose(file("same-name.json", () => new Promise((resolve, reject) => {
      finish = () => outcome === "read" ? resolve(data("old")) : reject(new Error("old file"));
    })));
    await choose(file("same-name.json", async () => data("new")));
    await act(async () => finish());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(restore());
    expect(state.restoreHere).toHaveBeenCalledWith({ file: JSON.parse(data("new")), password: "" });
  });

  it("discards a read that finishes after closing and reopening the form", async () => {
    let finish!: (value: string) => void;
    await show();
    await choose(file("old.json", () => new Promise(resolve => { finish = resolve; })));
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    await userEvent.click(screen.getByRole("button", { name: R.restore }));
    await act(async () => finish(data("old")));
    expect(restore()).toBeDisabled();
  });

  it("shows the read in progress and keeps the chosen filename in the file picker", async () => {
    let finish!: (value: string) => void;
    await show();
    const selected = file("my-backup.json", () => new Promise(resolve => { finish = resolve; }));
    await choose(selected);
    expect(screen.getByRole("status")).toHaveTextContent("Reading your file...");
    await act(async () => finish(data("ready")));
    expect(screen.queryByText("Reading your file...")).not.toBeInTheDocument();
    expect(screen.getByLabelText<HTMLInputElement>(/^Backup file/).files?.[0]).toBe(selected);
    expect(restore()).toBeEnabled();
  });

  it("explains an empty file before asking the trader to restore it", async () => {
    await show();
    await choose(file("empty.json", async () => ""));
    expect(screen.queryByRole("alert")).toHaveTextContent("That file is empty. Choose the backup for this key.");
    expect(restore()).toBeDisabled();
  });

  it("retries the same file after a failed read", async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error("file unavailable")).mockResolvedValue(data("new"));
    const retry = file("retry.json", read);
    await show();
    await choose(retry);
    expect(screen.getByRole("alert")).toHaveTextContent(R.cannotReadBackup);
    await choose(retry);
    expect(read).toHaveBeenCalledTimes(2);
    expect(restore()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the selected file and password fixed during a restore", async () => {
    state.restoreHere = vi.fn(() => new Promise<void>(() => {}));
    await show();
    await restoreBackup();
    expect(screen.getByLabelText(/^Backup file/)).toBeDisabled();
    expect(screen.getByLabelText(R.restorePassword)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled();
  });

  it("prepares the file while the local wallet loads and checks its address list before writing", async () => {
    state.walletReady = false;
    state.restoreHere = vi.fn();
    const view = open();
    await userEvent.click(await screen.findByRole("button", { name: R.restore }));
    await choose(file("local.json", async () => data(state.proxy)));
    expect(restore()).toBeDisabled();
    expect(screen.getByText("Checking the keys in this browser...")).toBeVisible();
    state.walletReady = true;
    // The wallet lists the address even when a pair lookup has not returned it.
    state.storedAddresses = [ss58(state.proxy)];
    view.redraw();
    await userEvent.click(restore());
    expect(screen.getByRole("alert")).toHaveTextContent(R.alreadyHere);
    expect(state.restoreHere).not.toHaveBeenCalled();
  });

  it("uses the existing local key even if the file spells its address differently", async () => {
    state.local = [{ address: state.proxy }];
    state.restoreHere = vi.fn();
    await show();
    await choose(file("same-key.json", async () => data(ss58(state.proxy))));
    await userEvent.click(restore());
    expect(state.restoreHere).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toHaveTextContent(R.alreadyHere);
  });

  it("keeps unexpected restore errors private and points to a result check", async () => {
    state.restoreHere = vi.fn().mockRejectedValue(new Error("internal wallet detail"));
    await show();
    await restoreBackup();
    expect(screen.getByRole("alert")).toHaveTextContent("We could not confirm the restore. Check your keys in this browser before you try again.");
    expect(screen.queryByText(/internal wallet detail/)).not.toBeInTheDocument();
    expect(state.success).not.toHaveBeenCalled();
  });
});

describe("a key with a lock", () => {
  const keyLock = { version: 1, id: "BwcHBwcHBwcHBwcHBwcHBw", salt: "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk" };
  const PASSWORD = "a different file password";
  const fill = async () => {
    await userEvent.type(screen.getByLabelText(R.backupPassword), PASSWORD);
    await userEvent.type(screen.getByLabelText(R.backupConfirm), PASSWORD);
    await userEvent.click(screen.getByRole("button", { name: R.downloadBackup }));
  };

  it("offers the lock for a key in this browser, and not for one elsewhere", async () => {
    state.local = [{ address: state.proxy }];
    open();
    expect(await screen.findByRole("button", { name: K.title })).toBeVisible();
  });
  it("does not offer a lock for a key that is in another browser", async () => {
    open();
    await screen.findByText(T.elsewhere);
    expect(screen.queryByRole("button", { name: K.title })).toBeNull();
  });
  it("opens with the passkey before a backup, and never asks for a password nobody knows", async () => {
    state.local = [{ address: state.proxy }];
    const pair = state.pair = { isLocked: true, meta: { keyLock }, unlock: vi.fn(() => { pair.isLocked = false; }) };
    openPasskey.mockResolvedValue("worked-out");
    open();
    await userEvent.click(await screen.findByRole("button", { name: R.backUp }));
    expect(screen.queryByLabelText(R.unlockPassword)).toBeNull();
    expect(screen.queryByLabelText(R.backupPassword)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: K.openBackup }));
    await userEvent.click(await screen.findByRole("button", { name: K.open }));
    expect(pair.unlock).toHaveBeenCalledWith("worked-out");
    expect(await screen.findByLabelText(R.backupPassword)).toBeVisible();
    expect(screen.queryByLabelText(R.unlockPassword)).toBeNull();
    await fill();
    expect(state.export).toHaveBeenCalledWith({ account: pair, password: "", backupPassword: PASSWORD });
  });
  it("still asks for the password of a key locked with one", async () => {
    state.local = [{ address: state.proxy }];
    state.pair = { isLocked: true, meta: {} };
    open();
    await userEvent.click(await screen.findByRole("button", { name: R.backUp }));
    expect(screen.getByLabelText(R.unlockPassword)).toBeVisible();
    expect(screen.queryByRole("button", { name: K.openBackup })).toBeNull();
  });
});

it("keeps the chosen key label legible beside the local device name", async () => {
  state.local = [{ address: state.proxy }];
  open();
  const selected = await screen.findByText(T.selected);
  expect(selected).toBeVisible();
  expect.soft(selected).toHaveClass("text-xs");
  expect.soft(selected).toHaveClass("text-text", "border", "border-structure");
  // A long device name and the chosen marker must be able to break before Back up.
  const backup = screen.getByRole("button", { name: R.backUp });
  expect.soft(selected.parentElement).toHaveClass("flex-wrap", "[overflow-wrap:anywhere]");
  expect.soft(backup).toHaveClass("col-start-2", "sm:col-start-auto");
  expect.soft(backup.parentElement?.querySelector("svg")).toHaveClass("text-muted");
  expect.soft(backup.parentElement).toHaveClass("grid", "grid-cols-[20px_minmax(0,1fr)]");
  expect(state.remove).not.toHaveBeenCalled();
});

for (const mode of ["loading", "unavailable", "ready"]) {
  it(`lets both backup actions scale with the chosen key when access is ${mode}`, async () => {
    const name = mode === "ready" ? "Desk" : "MyLongDeviceNameWithNoSpacesForThisKey";
    const key = { address: state.proxy, meta: { name } };
    state.local = [key];
    state.restoreHere = vi.fn();
    if (mode === "loading") state.read.mockReturnValueOnce(new Promise(() => {}));
    if (mode === "unavailable") state.read.mockRejectedValueOnce(new Error("offline"));
    open();
    await screen.findByText(mode === "loading" ? T.loading : mode === "unavailable" ? T.failed : T.noCaps);
    const chosen = screen.getByText(T.selected);
    const backup = screen.getByRole("button", { name: R.backUp });
    const restore = screen.getByRole("button", { name: R.restore });
    expect(backup.parentElement).toContainElement(chosen);
    expect(backup.parentElement).toHaveTextContent(name);
    expect(backup).toHaveAttribute("aria-expanded", "false");
    expect(backup.compareDocumentPosition(restore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const control of [backup, restore]) {
      expect.soft(control).not.toHaveClass("text-[13px]");
      expect(control).toHaveClass("min-h-[44px]");
      expect(control).toBeEnabled();
    }
    expect(state.export).not.toHaveBeenCalled();
    expect(state.restoreHere).not.toHaveBeenCalled();
    expect(state.sign).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });
}

describe("choosing where to remove a key", () => {
  it.each(["linked", "local", "blocked", "elsewhere"])("keeps the %s choices distinct from final confirmation", async mode => {
    state.removeHere = vi.fn();
    if (mode !== "elsewhere") state.local = [{ address: state.proxy }];
    if (mode === "local") state.read.mockResolvedValue({ ...snapshot(), devices: [] });
    if (mode === "blocked") {
      state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: "0x" + "ab".repeat(32),
        createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "pending" };
    }
    open();
    await screen.findByText(mode === "local" ? T.notLinked : T.noCaps);
    if (mode === "blocked") await screen.findByText(R.pending);
    const local = screen.queryByRole("button", { name: T.removeHere });
    const exchange = screen.queryByRole("button", { name: T.removeExchange });
    if (mode === "elsewhere") expect(local).toBeNull();
    else {
      expect(local).toBeEnabled();
      expect.soft(local!.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect.soft(local!.querySelector("svg")).toHaveClass("shrink-0");
    }
    if (mode === "local") expect(exchange).toBeNull();
    else if (mode === "blocked") {
      expect(exchange).toBeDisabled();
      expect(exchange).toHaveAttribute("title", R.blocked);
    } else await waitFor(() => expect(exchange).toBeEnabled());
    for (const trigger of [local, exchange]) {
      if (!trigger) continue;
      expect.soft(trigger).toHaveClass("trade-focus", "min-h-[44px]");
      expect(trigger).toHaveClass("bg-transparent");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
    }
    expect(state.estimate).not.toHaveBeenCalled();
    expect(state.sign).not.toHaveBeenCalled();
    expect(state.removeHere).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });
});

describe("linked key status refresh", () => {
  it.each(["refresh", "retry"])("keeps a %s read-only with explicit pending status and no double read", async mode => {
    state.local = [{ address: state.proxy }];
    open();
    const refresh = await screen.findByRole("button", { name: T.refresh });
    expect.soft(refresh).toHaveAccessibleDescription(T.checked("1,000"));
    if (mode === "retry") {
      state.read.mockRejectedValueOnce(new Error("offline"));
      await userEvent.click(refresh);
      await screen.findByText(T.failed);
    }
    const button = screen.getByRole("button", { name: mode === "retry" ? T.retry : T.refresh });
    if (mode === "retry") expect.soft(button).toHaveAccessibleDescription(T.failed);
    expect.soft(button).toHaveClass("trade-focus", "min-h-[44px]");
    const reads = state.read.mock.calls.length;
    let finish!: (value: unknown) => void;
    state.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect.soft(button).toHaveAccessibleName(T.checking);
    if (mode === "retry") {
      expect(screen.queryByText(T.noCaps)).toBeNull();
      expect(screen.queryByText(T.checked("1,000"))).toBeNull();
      expect(screen.getByText(T.chainUnknown)).toBeVisible();
    }
    await userEvent.click(button);
    expect(state.read).toHaveBeenCalledTimes(reads + 1);
    await act(async () => { finish({ ...snapshot(), block: "12345678901" }); });
    const updated = await screen.findByText(T.checked("12,345,678,901"));
    expect.soft(updated).toHaveAttribute("role", "status");
    expect(screen.getByRole("button", { name: T.refresh })).toBeEnabled();
    expect(state.sign).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.estimate).not.toHaveBeenCalled();
    expect(state.export).not.toHaveBeenCalled();
  });
});

it("keeps automatic permission reads quiet and leaves a reader who moved on in place", async () => {
  state.local = [{ address: state.proxy }];
  const { client } = open();
  const current = await screen.findByText(T.checked("1,000"));
  expect.soft(current).not.toHaveAttribute("role", "status");
  const refresh = screen.getByRole("button", { name: T.refresh });
  let finish!: (value: unknown) => void;
  state.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await userEvent.click(refresh);
  await screen.findByText(T.checking);
  const restore = screen.getByRole("button", { name: R.restore });
  restore.focus();
  await act(async () => { finish({ ...snapshot(), block: "1001" }); });
  expect(await screen.findByText(T.checked("1,001"))).toHaveAttribute("role", "status");
  expect(restore).toHaveFocus();
  state.read.mockResolvedValueOnce({ ...snapshot(), block: "1002" });
  await act(async () => { await refreshAccounts(client); });
  expect(await screen.findByText(T.checked("1,002"))).not.toHaveAttribute("role", "status");
  expect(restore).toHaveFocus();
});

it("uses the inline failure so a stale notice cannot outlast a successful retry", async () => {
  const { client } = open();
  const refresh = await screen.findByRole("button", { name: T.refresh });
  state.read.mockRejectedValueOnce(new Error("offline"));
  await userEvent.click(refresh);
  expect(await screen.findByText(T.failed)).toHaveAttribute("role", "alert");
  expect(client.getQueryCache().find({ queryKey: ["venue", "deviceAccess"], exact: false })?.meta?.errorShownInline).toBe(true);
});

it("does not carry focus from an immediate manual response into a later automatic read", async () => {
  const { client } = open();
  const refresh = await screen.findByRole("button", { name: T.refresh });
  state.read.mockResolvedValueOnce({ ...snapshot(), block: "1001" });
  await userEvent.click(refresh);
  await screen.findByText(T.checked("1,001"));
  refresh.blur();
  let finish!: (value: unknown) => void;
  state.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  void refreshAccounts(client);
  await screen.findByText(T.checking);
  await act(async () => { finish({ ...snapshot(), block: "1002" }); });
  await screen.findByText(T.checked("1,002"));
  expect(document.body).toHaveFocus();
});
