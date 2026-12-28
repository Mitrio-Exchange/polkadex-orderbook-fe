// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BRIDGE_TOKENS } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { useBridgeTerms } from "./useBridgeTerms";

const read = vi.hoisted(() => vi.fn());
vi.mock("./terms", () => ({ readBridgeTerms: read }));
const terms = { fee: 1n, least: 1n, most: null };
beforeEach(() => { read.mockReset().mockResolvedValue(terms); });

it("reads the rules for the coin and the direction, and says so while it does", async () => {
  const { result } = renderHook(() => useBridgeTerms(BRIDGE_TOKENS.usdt, true));
  expect(result.current.status).toBe("reading");
  await waitFor(() => expect(result.current).toMatchObject({ status: "ready", terms }));
  expect(read).toHaveBeenCalledWith(BRIDGE_TOKENS.usdt, true);
});

it("never shows the rules of the other direction, not even for one frame", async () => {
  const seen: [boolean, string][] = [];
  const { result, rerender } = renderHook(({ inbound }) => {
    const state = useBridgeTerms(BRIDGE_TOKENS.usdt, inbound);
    seen.push([inbound, state.status]);
    return state;
  }, { initialProps: { inbound: true } });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  let late!: (value: object) => void;
  read.mockReturnValueOnce(new Promise((resolve) => { late = resolve; }));
  rerender({ inbound: false });
  expect(seen.find(([inbound]) => !inbound)).toEqual([false, "reading"]);
  rerender({ inbound: true });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => late({ fee: 99n, least: 1n, most: null }));
  expect(result.current).toMatchObject({ terms });
});

it.each([[new BridgeStopped("closed"), "closed"], [new BridgeStopped("unread"), "unread"], [new Error("other"), "unread"]])("turns %s into %s", async (cause, status) => {
  read.mockRejectedValue(cause);
  const { result } = renderHook(() => useBridgeTerms(BRIDGE_TOKENS.usdt, true));
  await waitFor(() => expect(result.current.status).toBe(status));
});

it("reads again when asked", async () => {
  const { result } = renderHook(() => useBridgeTerms(BRIDGE_TOKENS.usdt, true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  read.mockResolvedValue({ ...terms, fee: 2n });
  act(() => result.current.refresh());
  expect(result.current.status).toBe("reading");
  await waitFor(() => expect(result.current).toMatchObject({ terms: { fee: 2n } }));
});

describe("while the page stays open", () => {
  beforeEach(() => { vi.useFakeTimers(); return () => vi.useRealTimers(); });
  const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

  it.each(["unread", "closed"] as const)("tries again by itself after %s", async (reason) => {
    read.mockRejectedValueOnce(new BridgeStopped(reason));
    const { result } = renderHook(() => useBridgeTerms(BRIDGE_TOKENS.usdt, true));
    await settle();
    expect(result.current.status).toBe(reason);
    await settle(30_000);
    expect(result.current).toMatchObject({ status: "ready", terms });
  });
  it("follows a new fee, and keeps the last rules on the screen while it reads", async () => {
    const seen: string[] = [];
    const { result, unmount } = renderHook(() => { const state = useBridgeTerms(BRIDGE_TOKENS.usdt, true); seen.push(state.status); return state; });
    await settle();
    seen.length = 0;
    read.mockResolvedValue({ ...terms, fee: 3n });
    await settle(30_000);
    expect(result.current).toMatchObject({ terms: { fee: 3n } });
    expect(seen).not.toContain("reading");
    unmount();
    const reads = read.mock.calls.length;
    await settle(90_000);
    expect(read).toHaveBeenCalledTimes(reads);
  });
  it("keeps the newest answer when an older one comes late", async () => {
    let late!: (value: object) => void;
    read.mockReturnValueOnce(new Promise((resolve) => { late = resolve; })).mockResolvedValue({ ...terms, fee: 3n });
    const { result } = renderHook(() => useBridgeTerms(BRIDGE_TOKENS.usdt, true));
    await settle(30_000);
    await act(async () => late({ ...terms, fee: 1n }));
    expect(result.current).toMatchObject({ terms: { fee: 3n } });
  });
});
