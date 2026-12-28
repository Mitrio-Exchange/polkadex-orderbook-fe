import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { useLagTime } from "./useLagTime";

const mock = vi.hoisted(() => ({ blockTimeMs: vi.fn() }));
vi.mock("../utils/orderbookService/venue/service", () => ({ venueService: () => mock }));
const open = () => {
  const client = new QueryClient();
  return renderHook(() => useLagTime(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
};

it("turns blocks into time with the network's own block time", async () => {
  mock.blockTimeMs.mockResolvedValue(12_000);
  const { result } = open();
  expect(result.current(100n)).toBeUndefined();
  await waitFor(() => expect(result.current(100n)).toBe("about 20 minutes"));
  expect(result.current(0n)).toBeUndefined();
});
it("gives no time for a gap that is too large to count", async () => {
  mock.blockTimeMs.mockResolvedValue(12_000);
  const { result } = open();
  await waitFor(() => expect(result.current(1n)).toBe("about 1 minute"));
  expect(result.current(9007199254740993n)).toBeUndefined(); expect(result.current(10n ** 400n)).toBeUndefined();
});
it.each([["unknown", async () => null], ["negative", async () => -6000], ["broken", async () => 0.5], ["failed", async () => { throw Error("offline"); }]])("gives no time for an %s block time", async (_name, read) => {
  mock.blockTimeMs.mockReset().mockImplementation(read);
  const { result } = open();
  await waitFor(() => expect(mock.blockTimeMs).toHaveBeenCalled());
  expect(result.current(100n)).toBeUndefined();
});
