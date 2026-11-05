import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useOrderReadiness } from "./useOrderReadiness";
import { ORDER_READINESS_MAX_AGE_MS } from "@/lib/trade/orderReadiness";

const check = vi.hoisted(() => vi.fn());
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => ({ orderReadiness: check }) }));
let client: QueryClient;
afterEach(() => { client?.clear(); focusManager.setFocused(undefined); onlineManager.setOnline(true); vi.useRealTimers(); vi.restoreAllMocks(); });
describe("readiness freshness without a user action", () => {
  it("reports a failed check while offline instead of leaving the read queued forever", async () => {
    vi.useFakeTimers(); onlineManager.setOnline(false);
    check.mockRejectedValue(new Error("offline")); client = new QueryClient();
    const view = renderHook(() => useOrderReadiness(true), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(view.result.current.state).toBe("failed"); expect(view.result.current.canSubmit()).toBe(false);
    check.mockResolvedValue({ state: "open", checkedAt: Date.now() });
    await act(async () => { onlineManager.setOnline(true); await vi.advanceTimersByTimeAsync(1); });
    expect(view.result.current.state).toBe("open"); expect(view.result.current.canSubmit()).toBe(true);
    view.unmount();
  });
  it("expires the displayed open state on its own timer in a background tab", async () => {
    vi.useFakeTimers(); focusManager.setFocused(false);
    check.mockResolvedValue({ state: "open", checkedAt: Date.now() });
    client = new QueryClient();
    const view = renderHook(() => useOrderReadiness(true), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(view.result.current.state).toBe("open");
    const held = view.result.current.canSubmit;
    await act(async () => { await vi.advanceTimersByTimeAsync(ORDER_READINESS_MAX_AGE_MS); });
    expect(view.result.current.state).toBe("stale"); expect(held()).toBe(false);
    view.unmount();
  });
  it("a held unlock callback cannot submit after its form unmounts", async () => {
    vi.useFakeTimers(); check.mockResolvedValue({ state: "open", checkedAt: Date.now() });
    client = new QueryClient();
    const view = renderHook(() => useOrderReadiness(true), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const held = view.result.current.canSubmit; expect(held()).toBe(true);
    view.unmount(); expect(held()).toBe(false);
  });
});
