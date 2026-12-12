import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useAllEvmTokenBalances, type EvmTokenSpec } from "./useAllEvmTokenBalances";

const read = vi.hoisted(() => vi.fn());
vi.mock("viem", async importOriginal => ({
  ...await importOriginal<typeof import("viem")>(),
  createPublicClient: () => ({ readContract: read }),
}));
vi.mock("./rpcTransport", () => ({ rpcTransport: () => ({}) }));

const address = (digit: string): `0x${string}` => `0x${digit.repeat(40)}`;
const token: EvmTokenSpec = { ticker: "USDC", tokenAddress: address("3"), decimals: 6 };
const wallet = (owner: string) => useAllEvmTokenBalances(owner, [token]);

beforeEach(() => { read.mockReset(); });

it("keeps a real zero while omitting an unread token", async () => {
  read.mockResolvedValueOnce(0n).mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useAllEvmTokenBalances(address("1"), [
    token, { ...token, ticker: "USDT", tokenAddress: address("4") },
  ]));
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(0));
  expect(result.current.balances.has("USDT")).toBe(false);
});

it("hides the last wallet balance while the new wallet is loading", async () => {
  read.mockResolvedValueOnce(1500000n).mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook(wallet, { initialProps: address("1") });
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(1.5));
  rerender(address("2"));
  expect(result.current.balances.size).toBe(0);
});

it("ignores a late reply from a previous wallet", async () => {
  let resolve!: (value: bigint) => void;
  const pending = new Promise<bigint>(done => { resolve = done; });
  read.mockReturnValueOnce(pending).mockResolvedValueOnce(2000000n);
  const { result, rerender } = renderHook(wallet, { initialProps: address("1") });
  rerender(address("2"));
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(2));
  await act(async () => { resolve(9000000n); await pending; });
  expect(result.current.balances.get("USDC")).toBe(2);
});

it.each([{ decimals: 8 }, { tokenAddress: address("4") }])(
  "refreshes a matching ticker after a spec change %o",
  async change => {
    read.mockResolvedValueOnce(1000000n).mockResolvedValueOnce(2000000n);
    const { result, rerender } = renderHook(
      (spec: EvmTokenSpec) => useAllEvmTokenBalances(address("1"), [spec]),
      { initialProps: token },
    );
    await waitFor(() => expect(result.current.balances.get("USDC")).toBe(1));
    const next = { ...token, ...change };
    rerender(next);
    await waitFor(() => expect(result.current.balances.get("USDC")).toBe(2000000 / 10 ** next.decimals));
    expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ address: next.tokenAddress }));
  },
);

it("invalidates an earlier read on refetch even for the same wallet", async () => {
  let resolve!: (value: bigint) => void;
  const pending = new Promise<bigint>(done => { resolve = done; });
  read.mockReturnValueOnce(pending).mockResolvedValueOnce(0n);
  const { result } = renderHook(() => wallet(address("1")));
  act(() => { void result.current.refetch(); });
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(0));
  await act(async () => { resolve(3000000n); await pending; });
  expect(result.current.balances.get("USDC")).toBe(0);
});

it("does not revive old funds on a quick switch back to the first wallet", async () => {
  read.mockResolvedValueOnce(5000000n).mockReturnValue(new Promise(() => {}));
  const { result, rerender } = renderHook(wallet, { initialProps: address("1") });
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(5));
  rerender(address("2"));
  rerender(address("1"));
  expect(result.current.isLoading).toBe(true);
  expect(result.current.balances.size).toBe(0);
});

it("withholds the prior amount before the new wallet effect runs", async () => {
  read.mockResolvedValueOnce(1000000n).mockReturnValue(new Promise(() => {}));
  const firstAmounts: (number | undefined)[] = [];
  const { result, rerender } = renderHook((owner: string) => {
    const state = wallet(owner);
    if (owner === address("2")) firstAmounts.push(state.balances.get("USDC"));
    return state;
  }, { initialProps: address("1") });
  await waitFor(() => expect(result.current.balances.get("USDC")).toBe(1));
  rerender(address("2"));
  expect(firstAmounts[0]).toBeUndefined();
});
