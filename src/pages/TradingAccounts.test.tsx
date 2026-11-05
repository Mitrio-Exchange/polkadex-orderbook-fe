import type { ReactNode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TradingAccounts } from "./TradingAccounts";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import { refreshAccounts } from "@orderbook/core/hooks/venueQueries";
import { ss58 } from "@/venue/codec";
import { DEVICE_REMOVAL as R } from "@/copy/deviceRemoval";
import type { RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DEVICE_REMOVAL_EVENT } from "@/lib/account/deviceRemoval";

const { state } = vi.hoisted(() => ({ state: {
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`,
  local: [] as { address: string }[], read: vi.fn(), sign: vi.fn(), remove: vi.fn(), setup: vi.fn(),
  removal: null as RemovalAttempt | null, export: vi.fn(), success: vi.fn(), pair: { isLocked: false },
} }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { sign: state.sign, getPair: () => state.pair } }) }));
vi.mock("sonner", () => ({ toast: { success: state.success, error: vi.fn() } }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({
  proxiesAccounts: [], localTradingAccounts: state.local, onRemoveTradingAccountFromChain: state.remove, onExportTradeAccount: state.export,
}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({ useOrderbookService: () => ({ assets: [] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: state.setup }) }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ deviceAccess: (main: string) => state.read(main),
  deviceRemoval: () => ({ read: () => state.removal }),
}) }));
vi.mock("./_shared", () => ({ Page: ({ children }: { children: ReactNode }) => <main>{children}</main>, PageTitle: () => null, ConnectGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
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
  state.local = [];
  state.removal = null;
  state.export.mockReset();
  state.read.mockImplementation(async () => snapshot());
});

describe("linked keys page with its real query hook", () => {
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
    expect(screen.getByRole("button", { name: "Restore from a backup file" })).toBeEnabled();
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
  it("keeps removal recovery visible even if the key list cannot load", async () => {
    state.removal = { version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`, createdAt: 1, beforeBlock: "1000", observedBlock: null, state: "pending" };
    state.read.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByText(R.pending)).toBeInTheDocument();
    expect(await screen.findByText(T.failed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: R.check })).toBeEnabled();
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
    await userEvent.type(screen.getByLabelText(R.backupPassword), "my backup file phrase");
    await userEvent.type(screen.getByLabelText(R.backupConfirm), "a different phrase");
    await userEvent.click(screen.getByRole("button", { name: "Download backup" }));
    expect(screen.getByRole("alert")).toHaveTextContent(R.backupMismatch);
    expect(state.export).not.toHaveBeenCalled();
  });
});
