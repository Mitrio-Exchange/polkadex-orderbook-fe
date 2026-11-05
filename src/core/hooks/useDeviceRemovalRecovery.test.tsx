import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { DEVICE_REMOVAL_EVENT, type RemovalAttempt } from "@/lib/account/deviceRemoval";
import { DeviceRemovalStatus } from "@/components/account/DeviceRemovalStatus";
import { useDeviceRemovalRecovery } from "./useDeviceRemovalRecovery";
import { useRemoveProxyAccount } from "./useRemoveProxyAcccount";
import type { RemovalFeeQuote } from "@/lib/account/removalFee";

const { state } = vi.hoisted(() => ({ state: {
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`, attempts: new Map<string, RemovalAttempt>(),
  readError: false, check: vi.fn(), start: vi.fn(), forget: vi.fn(), reset: vi.fn(),
} }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ forget: state.forget,
  deviceRemoval: (main: string) => ({
    read: () => { if (state.readError) throw new Error("corrupt"); return state.attempts.get(main) ?? null; },
    start: (proxy: string, wallet: unknown, review: RemovalFeeQuote) => state.start(main, proxy, wallet, review),
    check: async (hash: string) => { const next = await state.check(main, hash); state.attempts.set(main, next); return next; },
    acknowledge: async () => { state.attempts.delete(main); },
  }),
}) }));
vi.mock("../providers/user/profile", () => ({ useProfile: () => ({
  selectedAddresses: { mainAddress: state.main, tradeAddress: state.proxy }, onUserResetTradingAddress: state.reset,
}) }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({}) }));
const pending = (): RemovalAttempt => ({ version: 1, main: state.main, proxy: state.proxy, hash: `0x${"ab".repeat(32)}`, createdAt: 1, state: "pending", beforeBlock: "1000", observedBlock: null });
const review = (): RemovalFeeQuote => ({ main: state.main, proxy: state.proxy, genesisHash: `0x${"33".repeat(32)}`,
  venueId: 0, fee: "1", symbol: "UNIT", decimals: 12, callHex: "0x0102", specVersion: "1", transactionVersion: "1", tokenSource: "settings", quotedAt: Date.now() });
function Panel() { const recovery = useDeviceRemovalRecovery(state.main); return <DeviceRemovalStatus recovery={recovery} />; }
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => {
  vi.clearAllMocks(); state.main = `0x${"11".repeat(32)}`; state.readError = false; state.attempts.clear();
  state.check.mockImplementation(async (main) => state.attempts.get(main));
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
describe("removal recovery with real hooks and rendered status", () => {
  it("restores pending state without sending and confirms only after checking", async () => {
    const saved = pending(); state.attempts.set(state.main, saved);
    const view = render(<Panel />, { wrapper });
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.done })).not.toBeInTheDocument();
    view.unmount(); render(<Panel />, { wrapper });
    state.check.mockResolvedValue({ ...saved, state: "confirmed", observedBlock: "1001" });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByText(T.confirmed)).toBeInTheDocument();
    expect(state.start).not.toHaveBeenCalled();
    expect(state.reset).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: T.done }));
    expect(await screen.queryByText(T.confirmed)).not.toBeInTheDocument();
  });
  it("shows a check failure without hiding the saved pending request", async () => {
    state.attempts.set(state.main, pending()); state.check.mockRejectedValueOnce(new Error("offline"));
    render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    expect(await screen.findByText(T.checkFailed)).toBeInTheDocument();
    expect(screen.getByText(T.pending)).toBeInTheDocument();
    expect(state.reset).not.toHaveBeenCalled();
  });
  it.each(["storage", DEVICE_REMOVAL_EVENT])("refreshes after a %s event", async (event) => {
    const view = render(<Panel />, { wrapper });
    await act(async () => undefined);
    expect(view.container).toBeEmptyDOMElement();
    state.attempts.set(state.main, pending());
    act(() => { window.dispatchEvent(new Event(event)); });
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
  });
  it("shows corrupt storage and offers rereading it", async () => {
    state.readError = true;
    render(<Panel />, { wrapper });
    expect(await screen.findByText(T.readFailed)).toBeInTheDocument();
    state.readError = false; state.attempts.set(state.main, pending());
    await userEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.pending)).toBeInTheDocument();
  });
  it("does not reset or show an old wallet's late result under a new wallet", async () => {
    const saved = pending(); state.attempts.set(state.main, saved);
    let finish!: (value: RemovalAttempt) => void;
    state.check.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = render(<Panel />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: T.check }));
    state.main = `0x${"33".repeat(32)}`; view.rerender(<Panel />);
    await act(async () => { finish({ ...saved, state: "confirmed", observedBlock: "1001" }); });
    expect(state.reset).not.toHaveBeenCalled();
    expect(screen.queryByText(T.confirmed)).not.toBeInTheDocument();
  });
  it("does not report success or end trading when submission is uncertain", async () => {
    state.start.mockResolvedValue(pending());
    const success = vi.fn();
    const { result } = renderHook(() => useRemoveProxyAccount({ onSuccess: success }), { wrapper });
    await act(() => result.current.mutateAsync({ proxy: state.proxy, review: review(), selectedWallet: { address: state.main, signer: {} } as never }));
    expect(state.start).toHaveBeenCalledWith(state.main, state.proxy, expect.anything(), expect.objectContaining({ fee: "1", main: state.main, proxy: state.proxy }));
    expect(success).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled(); expect(state.forget).not.toHaveBeenCalled();
  });
  it("does not announce a late write result for a different selected wallet", async () => {
    const attempt = pending();
    let finish!: (value: RemovalAttempt) => void;
    state.start.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const success = vi.fn();
    const { result, rerender } = renderHook(() => useRemoveProxyAccount({ onSuccess: success }), { wrapper });
    let job!: Promise<unknown>;
    act(() => { job = result.current.mutateAsync({ proxy: state.proxy, review: review(), selectedWallet: { address: state.main, signer: {} } as never }); });
    await vi.waitFor(() => expect(state.start).toHaveBeenCalled());
    state.main = `0x${"33".repeat(32)}`; rerender();
    await act(async () => { finish({ ...attempt, state: "confirmed", observedBlock: "1001" }); await job; });
    expect(success).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled();
  });
});
