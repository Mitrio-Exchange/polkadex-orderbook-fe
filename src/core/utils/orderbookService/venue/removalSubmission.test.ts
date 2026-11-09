// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { sendRemoval } from "./removalSubmission";

describe("removal submission receipts", () => {
  it.each(["ExtrinsicSuccess", "ExtrinsicFailed"])("waits for finalization and unsubscribes after %s", async (method) => {
    let callback!: (result: unknown) => void;
    const stop = vi.fn();
    const tx = { send: vi.fn(async (cb) => { callback = cb; return stop; }) };
    const result = sendRemoval(tx as never);
    callback({ status: { isInBlock: true }, events: [{ event: { section: "system", method } }] });
    expect(stop).not.toHaveBeenCalled();
    callback({ status: { isFinalized: true }, events: [{ event: { section: "system", method } }] });
    expect(await result).toBe(method === "ExtrinsicSuccess" ? "finalized" : "failed");
    await Promise.resolve();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("does not call an empty finalized result a success", async () => {
    const tx = { send: async (cb: (r: unknown) => void) => { cb({ status: { isFinalized: true }, events: [] }); return vi.fn(); } };
    expect(await sendRemoval(tx as never)).toBe("unknown");
  });
  it("bounds a silent subscription and closes a late subscription handle", async () => {
    vi.useFakeTimers();
    try {
      let finish!: (stop: () => void) => void;
      const stop = vi.fn();
      const result = sendRemoval({ send: () => new Promise((resolve) => { finish = resolve; }) } as never);
      await vi.advanceTimersByTimeAsync(45_000);
      expect(await result).toBe("unknown");
      finish(stop);
      await Promise.resolve();
      expect(stop).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
  it("does not turn a transport rejection into a proven chain refusal", async () => {
    expect(await sendRemoval({ send: async () => { throw new Error("offline"); } } as never)).toBe("unknown");
  });
  it("does not lose the receipt when subscription cleanup throws", async () => {
    let callback!: (result: unknown) => void;
    const tx = { send: async (cb: typeof callback) => { callback = cb; return () => { throw new Error("closed socket"); }; } };
    const result = sendRemoval(tx as never);
    await Promise.resolve();
    expect(() => callback({ status: { isFinalized: true }, events: [{ event: { section: "system", method: "ExtrinsicSuccess" } }] })).not.toThrow();
    expect(await result).toBe("finalized");
  });
});
