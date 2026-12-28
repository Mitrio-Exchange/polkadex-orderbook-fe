// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { HALT_KEEP_MS, HALT_TIMEOUT_MS, haltReader, readHalted } from "./halt";

const api = (halted: unknown) => ({ query: { venueSettlement: { halted } } }) as never;
afterEach(() => vi.useRealTimers());

describe("whether the network has recorded a halt", () => {
  it.each([true, false])("reads %s from the settlement pallet", async (value) => {
    expect(await readHalted(async () => api(async () => ({ toJSON: () => value })), "VenueSettlement")).toBe(value);
  });
  it.each([
    ["a failed read", async () => { throw Error("offline"); }],
    ["an unreadable flag", async () => ({ toJSON: () => "true" })],
    ["a runtime without the flag", undefined],
  ])("claims neither state after %s", async (_name, halted) => {
    expect(await readHalted(async () => api(halted), "VenueSettlement")).toBeNull();
  });
  it("claims neither state when the network cannot be reached, or is slow", async () => {
    expect(await readHalted(async () => { throw Error("offline"); }, "VenueSettlement")).toBeNull();
    vi.useFakeTimers();
    const slow = readHalted(() => new Promise(() => undefined), "VenueSettlement");
    await vi.advanceTimersByTimeAsync(HALT_TIMEOUT_MS);
    expect(await slow).toBeNull();
  });
  it("asks once for a short time, then again", async () => {
    vi.useFakeTimers();
    const halted = vi.fn(async () => ({ toJSON: () => false }));
    const read = haltReader(async () => api(halted), "VenueSettlement");
    expect(await read()).toBe(false); vi.advanceTimersByTime(HALT_KEEP_MS - 1); await read();
    expect(halted).toHaveBeenCalledTimes(1);
    halted.mockResolvedValue({ toJSON: () => true } as never); vi.advanceTimersByTime(1);
    expect(await read()).toBe(true); expect(halted).toHaveBeenCalledTimes(2);
  });
});
