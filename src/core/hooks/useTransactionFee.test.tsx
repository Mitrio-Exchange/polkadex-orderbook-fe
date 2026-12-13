import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTransactionFee } from "./useTransactionFee";

const mock = vi.hoisted(() => ({ connected: true, online: true, rpc: "wss://fixture.invalid", version: "1" }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config: { genesisHash: "0xchain", get rpcUrl() { return mock.rpc; }, nativeDecimals: 12 } } }));
const api = { get isConnected() { return mock.online; }, runtimeVersion: { specVersion: { toString: () => mock.version } } };
vi.mock("../providers/public/nativeApi", () => ({ useNativeApi: () => ({ connected: mock.connected, api }) }));
vi.mock("../providers/user/connectWalletProvider", () => ({ useConnectWalletProvider: () => ({ selectedWallet: { address: "wallet" } }) }));
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const result = (units: string) => ({ partialFee: { toString: () => units, toNumber: () => Number(units) } });
const call = (hex: string, paymentInfo = vi.fn().mockResolvedValue(result("12800000000"))) => ({
  toHex: () => hex, paymentInfo, hash: { toString: () => hex }, meta: { toHuman: () => ({ name: "deposit", docs: [] }) },
});
beforeEach(() => { client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); mock.connected = true; mock.online = true; mock.rpc = "wss://fixture.invalid"; mock.version = "1"; });

afterEach(() => client.clear());

it("preserves the RPC fee's last unit beyond number precision", async () => {
  const extrinsic = call("0x01", vi.fn().mockResolvedValue(result("9007199254740993000001")));
  const { result: hook } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper });
  await waitFor(() => expect(hook.current.success).toBe(true));
  expect(hook.current.feeText).toBe("9007199254.740993000001");
  expect(extrinsic.paymentInfo).toHaveBeenCalledWith("alice");
});
it("keys quotes by encoded call and sender, even when factory source text is identical", async () => {
  let resolve!: (value: ReturnType<typeof result>) => void;
  const first = call("0x01"); const second = call("0x02", vi.fn(() => new Promise(r => { resolve = r; })));
  const { result: hook, rerender } = renderHook(({ extrinsic, sender }) => useTransactionFee({ sender, extrinsicFn: () => extrinsic as never }), { wrapper, initialProps: { extrinsic: first, sender: "alice" } });
  await waitFor(() => expect(hook.current.success).toBe(true));
  rerender({ extrinsic: second, sender: "alice" });
  await waitFor(() => expect(second.paymentInfo).toHaveBeenCalledWith("alice"));
  expect(hook.current.success).toBe(false); expect(hook.current.feeText).toBeNull();
  await act(async () => resolve(result("20000000000")));
  await waitFor(() => expect(hook.current.feeText).toBe("0.02"));
  rerender({ extrinsic: first, sender: "bob" });
  await waitFor(() => expect(first.paymentInfo).toHaveBeenCalledWith("bob"));
});
it("does not quote a missing or throwing call, or reuse a quote while disconnected", async () => {
  const extrinsic = call("0x01");
  const { result: hook, rerender } = renderHook(({ kind }) => useTransactionFee({ sender: "alice", extrinsicFn: () => { if (kind === "throw") throw Error("not ready"); return (kind === "null" ? null : extrinsic) as never; } }), { wrapper, initialProps: { kind: "call" } });
  await waitFor(() => expect(hook.current.success).toBe(true));
  mock.connected = false; rerender({ kind: "call" });
  expect(hook.current.success).toBe(false); expect(hook.current.feeText).toBeNull();
  mock.connected = true; rerender({ kind: "null" }); expect(hook.current.success).toBe(false);
  rerender({ kind: "throw" }); expect(hook.current.success).toBe(false);
  expect(extrinsic.paymentInfo).toHaveBeenCalledTimes(1);
});

it("stops waiting for an RPC that never answers", async () => {
  vi.useFakeTimers();
  try {
    const extrinsic = call("0x03", vi.fn(() => new Promise(() => undefined)));
    const { result: hook } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper });
    expect(hook.current.loading).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
    expect(hook.current.loading).toBe(false);
    expect(hook.current.success).toBe(false);
    expect(hook.current.feeText).toBeNull();
  } finally { vi.useRealTimers(); }
});

it("rebuilds the call when the runtime changes without replacing the API object", async () => {
  const extrinsicFn = vi.fn(() => call(`0x0${mock.version}`) as never);
  const { result: hook, rerender } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn }), { wrapper });
  await waitFor(() => expect(hook.current.hash).toBe("0x01"));
  mock.version = "2"; rerender();
  await waitFor(() => expect(hook.current.hash).toBe("0x02"));
});
it("does not show a late quote from a previous amount", async () => {
  let resolve!: (value: ReturnType<typeof result>) => void;
  const first = call("0x01", vi.fn(() => new Promise(r => { resolve = r; })));
  const second = call("0x02", vi.fn().mockResolvedValue(result("20000000000")));
  const { result: hook, rerender } = renderHook(({ extrinsic }) => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper, initialProps: { extrinsic: first } });
  await waitFor(() => expect(first.paymentInfo).toHaveBeenCalled());
  rerender({ extrinsic: second });
  await waitFor(() => expect(hook.current.feeText).toBe("0.02"));
  await act(async () => resolve(result("99000000000")));
  expect(hook.current.feeText).toBe("0.02");
});
it.each(["0", "-1", "bad"])("handles a real zero or a malformed fee without inventing one: %s", async (fee) => {
  const extrinsic = call("0x01", vi.fn().mockResolvedValue(result(fee)));
  const { result: hook } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper });
  await waitFor(() => expect(hook.current.loading).toBe(false));
  expect(hook.current.success).toBe(fee === "0");
  expect(hook.current.feeText).toBe(fee === "0" ? "0" : null);
});

it("honors the live connection when the provider retains its ready state during reconnect", async () => {
  const extrinsic = call("0x01");
  const { result: hook, rerender } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper });
  await waitFor(() => expect(hook.current.success).toBe(true));
  mock.online = false; rerender();
  expect(mock.connected).toBe(true);
  expect(hook.current.success).toBe(false);
  expect(hook.current.feeText).toBeNull();
});

it("allows retry only for a failed fee read with a usable call and sender", async () => {
  const price = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue(result("12800000000"));
  const extrinsic = call("0x04", price);
  const { result: hook, rerender } = renderHook(({ sender }) =>
    useTransactionFee({ sender, extrinsicFn: () => extrinsic as never }), { wrapper, initialProps: { sender: "alice" } });
  expect(hook.current.canRetry).toBe(false);
  await waitFor(() => expect(hook.current.canRetry).toBe(true));
  mock.online = false;
  rerender({ sender: "alice" });
  expect(hook.current.canRetry).toBe(false);
  mock.online = true;
  rerender({ sender: "" });
  expect(hook.current.canRetry).toBe(false);
  rerender({ sender: "alice" });
  await waitFor(() => expect(hook.current.success).toBe(true));
  expect(hook.current.canRetry).toBe(false);
});

it("hides retry while refreshing after a failed background read", async () => {
  const price = vi.fn().mockResolvedValueOnce(result("1")).mockRejectedValueOnce(Error("offline"))
    .mockImplementationOnce(() => new Promise(() => undefined));
  const extrinsic = call("0x05", price);
  const { result: hook } = renderHook(() => useTransactionFee({ sender: "alice", extrinsicFn: () => extrinsic as never }), { wrapper });
  await waitFor(() => expect(hook.current.success).toBe(true));
  await act(async () => { await hook.current.refresh(); });
  await waitFor(() => expect(hook.current.canRetry).toBe(true));
  act(() => { void hook.current.refresh(); });
  await waitFor(() => expect(hook.current.loading).toBe(true));
  expect(hook.current.canRetry).toBe(false);
});
