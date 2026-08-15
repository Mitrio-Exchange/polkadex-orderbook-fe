import { describe, expect, it } from "vitest";

import {
  PROXY_LIMIT,
  alsoEndsSession,
  describeRemoval,
  needsTypedConfirmation,
  proxySlots,
  slotLimitMessage,
} from "./removal";

describe("proxySlots", () => {
  it("uses the limit read from the runtime, which is 3", () => {
    // primitives/polkadex/src/lib.rs ProxyLimit::get() returns 3. Read from
    // source 2026-08-15; it had been folklore until then.
    expect(PROXY_LIMIT).toBe(3);
    expect(proxySlots(0)).toEqual({ used: 0, total: 3, remaining: 3, full: false });
    expect(proxySlots(3)).toEqual({ used: 3, total: 3, remaining: 0, full: true });
  });

  it("clamps rather than inventing a fourth slot when our view is stale", () => {
    // A count above the limit means we are behind the chain, not that the user
    // has more room.
    expect(proxySlots(5).remaining).toBe(0);
    expect(proxySlots(5).full).toBe(true);
  });

  it("survives a count that is not a number", () => {
    expect(proxySlots(NaN).used).toBe(0);
    expect(proxySlots(-2).used).toBe(0);
  });
});

describe("slotLimitMessage", () => {
  it("is silent when there is room", () => {
    expect(slotLimitMessage(proxySlots(1))).toBeNull();
  });

  it("names the way out, not just the limit", () => {
    /*
      "Limit reached" alone leaves someone stuck, and the remedy is exactly the
      distinction this module protects: remove from the EXCHANGE, which frees a
      slot, not from the device, which does not.
    */
    const msg = slotLimitMessage(proxySlots(3)) ?? "";
    expect(msg).toContain("Remove one from the exchange");
    expect(msg).toContain("3 of 3");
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

  it("says the chain removal is permanent and applies everywhere", () => {
    // The dangerous confusion: a user meaning "take it off this laptop" and
    // getting "revoke it forever, in every browser".
    const chain = describeRemoval("chain", { hasBackup: true });
    expect(chain.consequence).toContain("any browser");
    expect(chain.consequence).toContain("permanently");
    expect(chain.recoverable).toBe(false);
  });

  it("tells the truth about a device removal with no backup", () => {
    const withBackup = describeRemoval("device", { hasBackup: true });
    const without = describeRemoval("device", { hasBackup: false });

    expect(withBackup.recoverable).toBe(true);
    expect(withBackup.consequence).toContain("restore it here");

    expect(without.recoverable).toBe(false);
    expect(without.consequence).toContain("no backup");
    // Must not promise a restore that cannot happen.
    expect(without.consequence).not.toContain("restore it here");
  });

  it("says a device removal leaves other browsers working, both ways round", () => {
    for (const hasBackup of [true, false]) {
      expect(describeRemoval("device", { hasBackup }).consequence).toContain(
        "other browser"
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
