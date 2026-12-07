import { describe, expect, it } from "vitest";

import {
  alsoEndsSession,
  describeRemoval,
  needsTypedConfirmation,
  proxySlots,
  slotLimitMessage,
} from "./removal";
import { DEVICE_ACCESS as T } from "@/copy/deviceAccess";

describe("proxySlots", () => {
  it("requires the current runtime limit instead of assuming three", () => {
    expect(proxySlots(0, 7)).toEqual({ used: 0, total: 7, remaining: 7, full: false });
    expect(proxySlots(7, 7)).toEqual({ used: 7, total: 7, remaining: 0, full: true });
  });

  it("clamps rather than inventing a fourth slot when our view is stale", () => {
    // A count above the limit means we are behind the chain, not that the user
    // has more room.
    expect(proxySlots(5, 3).remaining).toBe(0);
    expect(proxySlots(5, 3).full).toBe(true);
  });

  it("refuses unknown counts and limits instead of showing zero", () => {
    expect(() => proxySlots(NaN, 3)).toThrow();
    expect(() => proxySlots(-2, 3)).toThrow();
    expect(() => proxySlots(0, undefined as never)).toThrow();
  });
});

describe("slotLimitMessage", () => {
  it("is silent when there is room", () => {
    expect(slotLimitMessage(proxySlots(1, 7))).toBeNull();
  });

  it("names the way out, not just the limit", () => {
    /*
      "Limit reached" alone leaves someone stuck, and the remedy is exactly the
      distinction this module protects: remove from the EXCHANGE, which frees a
      slot, not from the device, which does not.
    */
    expect(slotLimitMessage(proxySlots(7, 7))).toBe(T.full);
  });
});

describe("describeRemoval", () => {
  it("never lets the two removals read the same", () => {
    const device = describeRemoval("device", { hasBackup: true });
    const chain = describeRemoval("chain", { hasBackup: true });

    expect(device.label).not.toBe(chain.label);
    expect(device.consequence).not.toBe(chain.consequence);
    expect(device.onChain).toBe(false);
    expect(chain.onChain).toBe(true);
  });

  it("describes a chain request without promising permanent removal or a fixed fee token", () => {
    const chain = describeRemoval("chain", { hasBackup: true });
    expect(chain.consequence).toBe(T.removeChain);
    expect(chain.recoverable).toBe(false);
  });

  it("tells the truth about a device removal with no backup", () => {
    const withBackup = describeRemoval("device", { hasBackup: true });
    const without = describeRemoval("device", { hasBackup: false });

    expect(withBackup.recoverable).toBe(true);
    expect(withBackup.consequence).toContain("restore it here");

    expect(without.recoverable).toBe(false);
    expect(without.consequence).toBe(T.removeLocal);
  });

  it("says a device removal leaves other browsers working, both ways round", () => {
    for (const hasBackup of [true, false]) {
      expect(describeRemoval("device", { hasBackup }).consequence).toContain(
        "browsers"
      );
    }
  });
});

describe("needsTypedConfirmation", () => {
  it("is reserved for what cannot be undone", () => {
    /*
      Asking for a typed word every time trains people to type it without
      reading, which is worse than not asking. The friction has to mean
      something.
    */
    expect(needsTypedConfirmation(describeRemoval("chain", { hasBackup: true }))).toBe(true);
    expect(needsTypedConfirmation(describeRemoval("device", { hasBackup: false }))).toBe(true);
    expect(needsTypedConfirmation(describeRemoval("device", { hasBackup: true }))).toBe(false);
  });
});

describe("alsoEndsSession", () => {
  it("warns when the account being removed is the one in use", () => {
    // Otherwise a user removes an unrelated account, finds themselves logged
    // out, and assumes something broke.
    expect(alsoEndsSession("5Trade", "5Trade")).toBe(true);
    expect(alsoEndsSession("5Other", "5Trade")).toBe(false);
    expect(alsoEndsSession("5Trade", null)).toBe(false);
    expect(alsoEndsSession("", "")).toBe(false);
  });
});

it("explains where the key stays usable and which file restores it", () => {
  const result = describeRemoval("device", { hasBackup: true });
  expect(result.consequence).toBe("This removes the key here. Other browsers keep their copies. Use your backup file to restore it here.");
});
