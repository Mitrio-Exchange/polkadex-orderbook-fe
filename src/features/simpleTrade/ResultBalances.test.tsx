import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RESULT_BALANCES } from "@/copy/resultBalances";
import { ResultBalances } from "./ResultBalances";
import { ResultBalanceError } from "@/lib/trade/resultBalances";

const mock = vi.hoisted(() => ({ read: vi.fn(), trader: { mainAddress: "wallet", tradeAddress: "key" }, gate: vi.fn() }));
vi.mock("@orderbook/core/hooks/venueQueries", () => ({ useTrader: () => mock.trader }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ account: () => ({ resultBalances: mock.read }) }) }));
vi.mock("@/lib/account/useSigningGate", () => ({ useSigningGate: () => ({ run: mock.gate, unlockFor: null }) }));
vi.mock("@/components/account/UnlockModal", () => ({ UnlockModal: () => null }));
const target = { mainAddress: "wallet", tradeAddress: "key", marketId: "native-local:7", orderId: 31 };
const funds = { seq: 31, rows: [
  { assetId: "native", ticker: "PDEX", decimals: 12, free: "12.5", reserved: "3" },
  { assetId: "local:7", ticker: "USDT", decimals: 6, free: "70", reserved: "0" },
] };
let client: QueryClient;
beforeEach(() => { mock.trader = { mainAddress: "wallet", tradeAddress: "key" }; mock.read.mockReset(); mock.gate.mockReset().mockImplementation((action) => action()); client = new QueryClient(); });
afterEach(() => { client.clear(); });
function mount() { return render(<QueryClientProvider client={client}><ResultBalances target={target} /></QueryClientProvider>); }

it("shows both coins with separate spendable and waiting amounts", async () => {
  mock.read.mockResolvedValue(funds); mount();
  expect(await screen.findByText("12.5 PDEX")).toBeInTheDocument();
  expect(screen.getByText("3 PDEX")).toBeInTheDocument(); expect(screen.getByText("70 USDT")).toBeInTheDocument();
  expect(screen.getAllByText("Ready to trade")).toHaveLength(2);
  expect(screen.getAllByText("In waiting trades")).toHaveLength(2);
  expect(screen.getByText(/At the last check/)).toBeInTheDocument();
  expect(mock.read).toHaveBeenCalledWith(target.marketId, 31, expect.any(AbortSignal));
});
it.each(["failed", "behind"] as const)("keeps %s separate from a zero balance", async (reason) => {
  mock.read.mockRejectedValue(new ResultBalanceError(reason)); mount();
  await screen.findByRole("button", { name: "Check funds again" });
  expect.soft(screen.getByRole("button", { name: RESULT_BALANCES.retry })).toHaveClass("text-text", "underline");
  expect(screen.queryByText("0 USDT")).not.toBeInTheDocument(); expect(mock.read).toHaveBeenCalledTimes(1);
  mock.read.mockResolvedValue(funds); fireEvent.click(screen.getByRole("button", { name: "Check funds again" }));
  expect(await screen.findByText("70 USDT")).toBeInTheDocument(); expect(mock.gate).not.toHaveBeenCalled();
});
it("hides old amounts during a refresh and after a failed refresh", async () => {
  mock.read.mockResolvedValueOnce(funds); mount(); await screen.findByText("70 USDT");
  let fail!: (error: Error) => void; mock.read.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
  fireEvent.click(screen.getByRole("button", { name: "Check funds again" }));
  await screen.findByText("Checking your trading funds..."); expect(screen.queryByText("70 USDT")).not.toBeInTheDocument();
  await act(async () => fail(new ResultBalanceError("failed")));
  await screen.findByText(/We could not read your funds/); expect(screen.queryByText("70 USDT")).not.toBeInTheDocument();
});
it("unlocks only after a request, then repeats only the balance read", async () => {
  mock.read.mockRejectedValueOnce(new ResultBalanceError("locked")); mount();
  await screen.findByRole("button", { name: "Unlock to check funds" }); expect(mock.gate).not.toHaveBeenCalled();
  mock.read.mockResolvedValue(funds); fireEvent.click(screen.getByRole("button", { name: "Unlock to check funds" }));
  await screen.findByText("70 USDT"); expect(mock.gate).toHaveBeenCalledTimes(1); expect(mock.read).toHaveBeenCalledTimes(2);
});
it("aborts a pending read when the result closes", async () => {
  mock.read.mockReturnValue(new Promise(() => {})); const view = mount();
  const signal = mock.read.mock.calls[0][2]; view.unmount(); expect(signal.aborted).toBe(true);
});
it("aborts and hides the old wallet's result after selection changes", async () => {
  mock.read.mockReturnValue(new Promise(() => {})); const view = mount(); const signal = mock.read.mock.calls[0][2];
  mock.trader = { mainAddress: "other", tradeAddress: "other-key" };
  view.rerender(<QueryClientProvider client={client}><ResultBalances target={target} /></QueryClientProvider>);
  await screen.findByText("This result is for another wallet or key.");
  expect(signal.aborted).toBe(true); expect(mock.read).toHaveBeenCalledTimes(1);
});
it.each(["unmount", "wallet"])("does not resume a held unlock after %s", async (change) => {
  mock.read.mockRejectedValue(new ResultBalanceError("locked")); let held!: () => Promise<void>;
  mock.gate.mockImplementation((action) => { held = action; }); const view = mount();
  fireEvent.click(await screen.findByRole("button", { name: "Unlock to check funds" })); await waitFor(() => expect(held).toBeDefined());
  if (change === "unmount") view.unmount();
  else { mock.trader = { mainAddress: "other", tradeAddress: "other-key" }; view.rerender(<QueryClientProvider client={client}><ResultBalances target={target} /></QueryClientProvider>); }
  await act(held); expect(mock.read).toHaveBeenCalledTimes(1);
});
