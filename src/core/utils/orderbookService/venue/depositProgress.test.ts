import { afterEach, expect, it, vi } from "vitest";
import { readDepositProgress } from "./depositProgress";

// The actual public health shape: no wallet, pallet, genesis hash or per-deposit receipt.
const health = (nonce: number) => ({ role: "sequencer", last_ingress_nonce: nonce, chain_lag: 0, order_entry_open: true, fatal: false });
afterEach(() => vi.useRealTimers());
it("distinguishes a node still behind from its report that the deposit was applied", async () => {
  expect(await readDepositProgress({ health: async () => health(40) } as never, "41")).toBe("waiting");
  expect(await readDepositProgress({ health: async () => health(41) } as never, "41")).toBe("applied");
});
it("does not pretend a malformed or rounded health response proves progress", async () => {
  for (const value of [null, {}, health(Number.MAX_SAFE_INTEGER + 1)]) {
    await expect(readDepositProgress({ health: async () => value } as never, "41")).rejects.toThrow();
  }
});
it("bounds a check even when its dependency ignores cancellation", async () => {
  vi.useFakeTimers(); const promise = readDepositProgress({ health: () => new Promise(() => {}) } as never, "41");
  const checked = expect(promise).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(5_001); await checked;
});
it("does not read after cancellation", async () => {
  const stop = new AbortController(); stop.abort(); const read = vi.fn();
  await expect(readDepositProgress({ health: read } as never, "41", stop.signal)).rejects.toThrow();
  expect(read).not.toHaveBeenCalled();
});
