// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useSubstrateNativeBalance } from "./useSubstrateNativeBalance";

const { api, account } = vi.hoisted(() => ({ api: vi.fn(), account: vi.fn() }));
vi.mock("./substrateApiSingleton", () => ({ getSubstrateApi: api }));
type Update = (value: { toJSON: () => unknown }) => void;
const row = (free: unknown) => ({ toJSON: () => ({ data: { free } }) });

beforeEach(() => {
  vi.resetAllMocks();
  api.mockResolvedValue({ query: { system: { account } } });
});

it("keeps an unread or malformed balance unknown and distinguishes an observed zero", async () => {
  let update!: Update;
  account.mockImplementation(async (_address, cb) => { update = cb; return vi.fn(); });
  const { result, rerender } = renderHook(({ address }) => useSubstrateNativeBalance(address, { decimals: 2 }), {
    initialProps: { address: "" },
  });
  expect(result.current.balance).toBeNull();
  rerender({ address: "a" });
  await waitFor(() => expect(update).toBeTypeOf("function"));
  expect(result.current.balance).toBeNull();
  act(() => update(row("150")));
  expect(result.current.balance).toBe(1.5);
  for (const bad of [undefined, "", "invalid", -1]) {
    act(() => update(row(bad)));
    expect(result.current.balance).toBeNull();
  }
  act(() => update(row("0x00")));
  expect(result.current.balance).toBe(0);
});

it.each(["connect", "subscribe"])("keeps a failed %s read unknown and finishes loading", async reason => {
  (reason === "connect" ? api : account).mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useSubstrateNativeBalance("wallet"));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.balance).toBeNull();
});

it("clears the previous wallet and releases a subscription that opens after a switch", async () => {
  let finish!: (off: () => void) => void;
  let first!: Update;
  let second!: Update;
  const offFirst = vi.fn();
  const offSecond = vi.fn();
  account.mockImplementationOnce((_address, update) => {
    first = update;
    return new Promise(resolve => { finish = resolve; });
  }).mockImplementationOnce(async (_address, update) => {
    second = update;
    return offSecond;
  });
  const { result, rerender, unmount } = renderHook(({ address }) => useSubstrateNativeBalance(address, { decimals: 0 }), {
    initialProps: { address: "a" },
  });
  await waitFor(() => expect(first).toBeTypeOf("function"));
  act(() => first(row("9")));
  rerender({ address: "b" });
  expect(result.current.balance).toBeNull();
  await waitFor(() => expect(second).toBeTypeOf("function"));
  await act(async () => finish(offFirst));
  expect(offFirst).toHaveBeenCalledOnce();
  act(() => { second(row("3")); first(row("11")); });
  expect(result.current.balance).toBe(3);
  unmount();
  expect(offSecond).toHaveBeenCalledOnce();
});
