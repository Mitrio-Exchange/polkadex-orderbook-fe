import type { ReactNode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TradingAccounts } from "./TradingAccounts";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";
import { refreshAccounts } from "@orderbook/core/hooks/venueQueries";
import { ss58 } from "@/venue/codec";

const { state } = vi.hoisted(() => ({ state: {
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`,
  local: [] as { address: string }[], read: vi.fn(), sign: vi.fn(), remove: vi.fn(), setup: vi.fn(),
} }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { sign: state.sign } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy } }) }));
vi.mock("@orderbook/core/providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({
  proxiesAccounts: [], localTradingAccounts: state.local, onRemoveTradingAccountFromChain: state.remove,
}) }));
vi.mock("@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService", () => ({ useOrderbookService: () => ({ assets: [] }) }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => ({ onToogleConnectExtension: state.setup }) }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ deviceAccess: (main: string) => state.read(main) }) }));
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
});
