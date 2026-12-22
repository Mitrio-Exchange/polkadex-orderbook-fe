import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { refusal, rejection } from "@/venue/errors";
import { useWithdraw } from "./useWithdraw";

/*
 * Send to wallet's button says "Confirm in wallet" (sprint 2). That is true only
 * because the request is signed by the WALLET (walletKey with the main
 * address's signer), never by this device's trading key. This test pins it.
 */

const mock = vi.hoisted(() => ({
  withdraw: vi.fn(),
  withdrawalAttempts: vi.fn(),
  walletKey: vi.fn(),
  getSigner: vi.fn(),
  trader: { main: "5Main", proxy: "5Device" },
}));

vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: "5Main", tradeAddress: "5Device" }, getSigner: mock.getSigner }),
}));
vi.mock("./venueQueries", () => ({ useTrader: () => mock.trader, refreshFunds: () => Promise.resolve() }));
vi.mock("../utils/orderbookService/venue/service", () => ({
  walletKey: mock.walletKey,
  venueService: () => ({ account: () => ({ withdraw: mock.withdraw, withdrawalAttempts: mock.withdrawalAttempts }) }),
}));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  client = new QueryClient();
  mock.getSigner.mockReset().mockReturnValue("wallet-signer");
  mock.walletKey.mockReset().mockReturnValue({ address: "5Main", sign: vi.fn() });
  mock.withdraw.mockReset().mockResolvedValue({ logged: true, rejected: null, seq: 7 });
});

it("signs a send to the wallet with the wallet's key, not this device's", async () => {
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  let outcome: unknown;
  await act(async () => {
    outcome = await result.current.mutateAsync({ asset: "1", amount: "2" });
  });
  expect(mock.getSigner).toHaveBeenCalledWith("5Main");
  expect(mock.walletKey).toHaveBeenCalledWith("5Main", "wallet-signer");
  // The key handed to the venue is the wallet key, and the device address is never used to sign.
  expect(mock.withdraw).toHaveBeenCalledWith({ asset: "1", amount: "2" }, mock.walletKey.mock.results[0].value, expect.any(Object));
  expect(mock.getSigner).not.toHaveBeenCalledWith("5Device");
  expect(outcome).toEqual({ state: "requested", seq: 7 });
});

it("rereads local requests on a storage event without a wallet prompt", async () => {
  mock.withdrawalAttempts.mockReturnValueOnce([]).mockReturnValue([{ nonce: 19 }]);
  const { result } = renderHook(() => useWithdraw(true), { wrapper });
  await waitFor(() => expect(result.current.attempts).toEqual([]));
  act(() => window.dispatchEvent(new Event("storage")));
  await waitFor(() => expect(result.current.attempts).toEqual([{ nonce: 19 }]));
  expect(mock.withdraw).not.toHaveBeenCalled();
  expect(mock.getSigner).not.toHaveBeenCalled();
});

it("refreshes the tracker on a same-tab write and never waits for network access", async () => {
  const { onlineManager } = await import("@tanstack/react-query");
  onlineManager.setOnline(false);
  try {
    mock.withdrawalAttempts.mockReset().mockReturnValueOnce([]).mockReturnValue([{ nonce: 31 }]);
    const { result } = renderHook(() => useWithdraw(true), { wrapper });
    await waitFor(() => expect(result.current.attempts).toEqual([]));
    act(() => window.dispatchEvent(new Event("venue-withdrawal-request")));
    await waitFor(() => expect(result.current.attempts).toEqual([{ nonce: 31 }]));
    expect(mock.getSigner).not.toHaveBeenCalled();
  } finally { onlineManager.setOnline(true); }
});

it("reports whether a retry replaced stale saved requests without signing", async () => {
  mock.withdrawalAttempts.mockReset().mockReturnValueOnce([]).mockImplementationOnce(() => { throw Error("unreadable"); })
    .mockReturnValue([{ nonce: 9 }]);
  const { result } = renderHook(() => useWithdraw(true), { wrapper });
  await waitFor(() => expect(result.current.attempts).toEqual([]));
  await act(async () => { expect(await result.current.retrySaved()).toBe(false); });
  await act(async () => { expect(await result.current.retrySaved()).toBe(true); });
  await waitFor(() => expect(result.current.attempts).toEqual([{ nonce: 9 }]));
  expect(mock.getSigner).not.toHaveBeenCalled();
});

it("holds confirmation during a fresh read even when cached requests exist", async () => {
  let finish!: () => void;
  mock.withdrawalAttempts.mockReset().mockReturnValueOnce([]).mockImplementationOnce(() =>
    new Promise(resolve => { finish = () => resolve([]); }));
  const { result } = renderHook(() => useWithdraw(true), { wrapper });
  await waitFor(() => expect(result.current.attempts).toEqual([]));
  act(() => { void result.current.retrySaved(); });
  await waitFor(() => expect(result.current.reading).toBe(true));
  act(() => finish());
  await waitFor(() => expect(result.current.reading).toBe(false));
});

const endpoint = "POST /v1/withdrawals";
it.each([
  ["conflicting retry", refusal(409, { reason: "bad_nonce", error: "the withdrawal is refused" }, endpoint), "unknown"],
  ["blank rejection", rejection("  ", endpoint), "unknown"],
  ["named refusal", refusal(409, { reason: "bad_withdrawal" }, endpoint), "refused"],
  ["legacy refusal", refusal(503, { error: "new withdrawals are closed" }, endpoint), "refused"],
  ["logged refusal", rejection("InsufficientFunds", endpoint), "refused"],
] as const)("reports a %s after the wallet sends", async (_label, error, state) => {
  mock.withdraw.mockImplementationOnce(async (_send, _key, control) => {
    control.beforeSend();
    throw error;
  });
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync({ asset: "native", amount: "2" })).resolves.toEqual({ state });
  });
  expect(mock.withdraw).toHaveBeenCalledOnce();
});

it.each([0, -1])("keeps a send with sequence %s unknown", async seq => {
  mock.withdraw.mockResolvedValueOnce({ logged: true, rejected: null, seq });
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync({ asset: "native", amount: "2" })).resolves.toEqual({ state: "unknown" });
  });
});

it("does not treat a blank refusal as an accepted send", async () => {
  mock.withdraw.mockResolvedValueOnce({ logged: true, rejected: "", seq: 7 });
  const { result } = renderHook(() => useWithdraw(), { wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync({ asset: "native", amount: "2" })).resolves.toEqual({ state: "unknown" });
  });
});
