import { TransferResult } from "@/components/wallet/TransferResult";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useDepositProgress } from "./useDepositProgress";

const mock = vi.hoisted(() => ({ main: "wallet-a", gatewayUrl: "https://node.invalid", read: vi.fn() }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "chain", venueId: 0, pallet: "VenueSettlement", get gatewayUrl() { return mock.gatewayUrl; } } } }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: mock.main } }) }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ depositProgress: mock.read }) }));
const target = { mainAddress: "wallet-a", genesisHash: "chain", venueId: 0, pallet: "VenueSettlement", gatewayUrl: "https://node.invalid",
  receipt: { state: "finalized" as const, hash: "hash", blockHash: "block", ingressNonce: "41" } };
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => { mock.main = "wallet-a"; mock.gatewayUrl = target.gatewayUrl; mock.read.mockReset().mockResolvedValue("waiting"); client = new QueryClient(); });
afterEach(() => { client.clear(); vi.useRealTimers(); });
it("reads only the finalized transfer's nonce and deduplicates refresh clicks", async () => {
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await waitFor(() => expect(result.current.checking).toBe(false));
  expect(mock.read).toHaveBeenCalledWith("41", expect.any(AbortSignal));
  mock.read.mockResolvedValue("applied");
  await act(async () => { await Promise.all([result.current.refresh(), result.current.refresh()]); });
  await waitFor(() => expect(result.current.state).toBe("applied"));
  expect(mock.read).toHaveBeenCalledTimes(2);
});
it("does not apply a late result to another wallet or keep an old refresh usable", async () => {
  let resolve!: (state: string) => void;
  mock.read.mockReturnValue(new Promise(r => { resolve = r; }));
  const { result, rerender, unmount } = renderHook(() => useDepositProgress(target), { wrapper });
  const oldRefresh = result.current.refresh;
  await waitFor(() => expect(mock.read).toHaveBeenCalledOnce());
  const signal = mock.read.mock.calls[0][1] as AbortSignal;
  mock.main = "wallet-b"; rerender();
  expect(signal.aborted).toBe(true); expect(result.current.state).toBe("failed");
  await act(async () => { resolve("applied"); await oldRefresh(); });
  expect(result.current.state).toBe("failed"); expect(mock.read).toHaveBeenCalledOnce();
  unmount(); await oldRefresh(); expect(mock.read).toHaveBeenCalledOnce();
});
it("does not query a replacement gateway with the previous context", () => {
  mock.gatewayUrl = "https://other.invalid";
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  expect(result.current.state).toBe("failed"); expect(mock.read).not.toHaveBeenCalled();
});
it("reports a read failure and allows a read-only retry", async () => {
  mock.read.mockRejectedValueOnce(Error("offline"));
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await waitFor(() => expect(result.current.state).toBe("failed"));
  await act(async () => { await result.current.refresh(); });
  await waitFor(() => expect(result.current.state).toBe("waiting"));
});
it("stops automatic polling after one minute without calling it a failed transfer", async () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useDepositProgress(target), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(70_000); });
  const reads = mock.read.mock.calls.length;
  expect(reads).toBeGreaterThan(1); expect(result.current.state).toBe("waiting");
  await act(async () => { await vi.advanceTimersByTimeAsync(70_000); });
  expect(mock.read).toHaveBeenCalledTimes(reads);
});

function progressResult(context: typeof target | null) {
  return <MemoryRouter><TransferResult result={{ outcome: target.receipt, amount: "1", ticker: "UNIT", context }} /></MemoryRouter>;
}

it.each(["wallet", "gateway", "missing"])("offers no inactive check after a %s context mismatch", async change => {
  if (change === "wallet") mock.main = "wallet-b";
  if (change === "gateway") mock.gatewayUrl = "https://other.invalid";
  render(progressResult(change === "missing" ? null : target), { wrapper });
  expect(screen.getByText(P.finalized)).toBeVisible();
  expect(screen.queryByRole("button", { name: P.check })).toBeNull();
  expect(screen.getByText(/same wallet.*network/i)).toHaveTextContent(/do not send.*again/i);
  expect(mock.read).not.toHaveBeenCalled();
});

it("restores a real read-only retry when the original wallet returns", async () => {
  mock.main = "wallet-b";
  mock.read.mockRejectedValueOnce(Error("offline")).mockResolvedValue("applied");
  const view = render(progressResult(target), { wrapper });
  expect(screen.queryByRole("button", { name: P.check })).toBeNull();
  mock.main = target.mainAddress;
  view.rerender(progressResult(target));
  await screen.findByText(P.checkFailed);
  await userEvent.click(screen.getByRole("button", { name: P.check }));
  expect(await screen.findByText(P.applied)).toBeVisible();
  expect(mock.read).toHaveBeenCalledTimes(2);
  expect(mock.read).toHaveBeenLastCalledWith("41", expect.any(AbortSignal));
});

it("gives transfer result actions and destinations touch targets", async () => {
  render(<MemoryRouter><TransferResult back={vi.fn()} result={{
    outcome: target.receipt, amount: "1", ticker: "UNIT", context: target,
  }} /></MemoryRouter>, { wrapper });
  await screen.findByText(P.waiting);
  for (const name of [P.check, P.copy, P.again]) {
    expect(screen.getByRole("button", { name })).toHaveClass("min-h-[44px]");
  }
  for (const name of [P.activity, P.funds]) {
    expect(screen.getByRole("link", { name })).toHaveClass("min-h-[44px]");
  }
});

it("describes the transfer retry with the current status", async () => {
  mock.read.mockRejectedValueOnce(Error("offline"));
  render(progressResult(target), { wrapper });
  await screen.findByText(P.checkFailed);
  const action = screen.getByRole("button", { name: P.check });
  expect(action).toHaveAccessibleDescription(P.checkFailed);
  await userEvent.click(action);
  await screen.findByText(P.waiting);
  expect(action).toHaveAccessibleDescription(P.waiting);
});

it("moves keyboard focus to exchange progress when the transfer retry disappears", async () => {
  mock.read.mockRejectedValueOnce(Error("offline")).mockResolvedValue("applied");
  render(progressResult(target), { wrapper });
  await screen.findByText(P.checkFailed);
  screen.getByRole("button", { name: P.check }).focus();
  await userEvent.keyboard("{Enter}");
  const report = await screen.findByText(P.applied);
  expect(report).toHaveFocus();
  expect(report).toHaveAccessibleDescription(P.reported);
  expect(mock.read).toHaveBeenCalledTimes(2);
});

it.each([true, false])("retains focus during a transfer read and respects navigation away: %s", async move => {
  let finish!: (state: string) => void;
  mock.read.mockRejectedValueOnce(Error("offline")).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(progressResult(target), { wrapper });
  await screen.findByText(P.checkFailed);
  const retry = screen.getByRole("button", { name: P.check });
  retry.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByText(P.checking);
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute("aria-disabled", "true");
  expect(retry).toHaveAccessibleDescription(P.checking);
  await userEvent.keyboard("{Enter}");
  expect(mock.read).toHaveBeenCalledTimes(2);
  if (move) await userEvent.tab();
  await act(async () => { finish(move ? "applied" : "waiting"); });
  if (move) {
    await screen.findByText(P.applied);
    expect(screen.getByRole("button", { name: P.copy })).toHaveFocus();
  } else {
    await screen.findByText(P.waiting);
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
  }
});

it("moves focus to the context remedy when the wallet changes on the retry", async () => {
  const view = render(progressResult(target), { wrapper });
  await screen.findByText(P.waiting);
  screen.getByRole("button", { name: P.check }).focus();
  mock.main = "wallet-b";
  view.rerender(progressResult(target));
  expect(screen.getByText(P.checkContext)).toHaveFocus();
  expect(mock.read).toHaveBeenCalledOnce();
});

it("does not move focus to an initial report or an unrelated result", async () => {
  mock.read.mockResolvedValue("applied");
  render(progressResult(target), { wrapper });
  await screen.findByText(P.applied);
  expect(document.body).toHaveFocus();
});

it("does not reclaim focus when a user leaves the retry before a result", async () => {
  let finish!: (state: string) => void;
  mock.read.mockRejectedValueOnce(Error("offline")).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(progressResult(target), { wrapper });
  await screen.findByText(P.checkFailed);
  const retry = screen.getByRole("button", { name: P.check });
  retry.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByText(P.checking);
  retry.blur();
  expect(document.body).toHaveFocus();
  await act(async () => { finish("applied"); });
  await screen.findByText(P.applied);
  expect(document.body).toHaveFocus();
});
