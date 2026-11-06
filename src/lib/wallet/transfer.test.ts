import { describe, expect, it } from "vitest";

import {
  OTHER_DIRECTION,
  directionCopy,
  parseDirection,
  sourceBalance,
  transferReadiness,
} from "./transfer";

const ok = { funding: "100", trading: "50" };

/**
 * Narrows properly.
 *
 * `r.ok || r.reason` compiles by accident of union access rather than by
 * narrowing, and I reached for it twice in one session before noticing. It also
 * silently passes when the call unexpectedly SUCCEEDS, which is the failure a
 * test should shout about.
 */
const blockedBecause = (r: ReturnType<typeof transferReadiness>): string => {
  if (r.ok) throw new Error("expected the transfer to be blocked, but it was ready");
  return r.reason;
};

describe("parseDirection", () => {
  it("defaults to the move a new user is sent here for", () => {
    // To-trading is the step between having funds and being able to trade.
    // Defaulting the other way puts an exit path in front of someone starting.
    expect(parseDirection(null)).toBe("to-trading");
    expect(parseDirection("")).toBe("to-trading");
    expect(parseDirection("nonsense")).toBe("to-trading");
  });

  it("honours an explicit direction", () => {
    expect(parseDirection("to-funding")).toBe("to-funding");
    expect(parseDirection("to-trading")).toBe("to-trading");
  });
});

describe("directionCopy", () => {
  it("never lets the two directions read the same", () => {
    const a = directionCopy("to-trading");
    const b = directionCopy("to-funding");
    expect(a.action).not.toBe(b.action);
    expect(a.from).toBe(b.to);
    expect(a.to).toBe(b.from);
  });

  it("says the funding direction is NOT an exit from Polkadex", () => {
    /*
      This direction used to be labelled "Withdraw". On a self-custodial
      exchange, "withdraw" meaning "moved two inches sideways" is the failure
      that makes someone believe their money left and never arrived.
    */
    const msg = directionCopy("to-funding").result;
    expect(msg).toContain("still on Polkadex");
    expect(msg).toContain("Bridge");
  });

  it("tells the trading direction they can now trade", () => {
    expect(directionCopy("to-trading").result).toContain("trade with it now");
  });
});

describe("sourceBalance", () => {
  it("limits each direction by the balance it spends", () => {
    expect(sourceBalance("to-trading", ok)).toBe("100");
    expect(sourceBalance("to-funding", ok)).toBe("50");
  });

  it("passes an unknown balance through as unknown", () => {
    expect(sourceBalance("to-trading", { funding: null, trading: "1" })).toBeNull();
  });
});

describe("transferReadiness", () => {
  const base = {
    direction: "to-trading" as const,
    raw: "10",
    balances: ok,
    assetSelected: true,
    hasTradingAccount: true,
  };

  it("accepts a good move", () => {
    expect(transferReadiness(base)).toEqual({ ok: true, amount: 10, text: "10" });
  });

  it("carries the amount as TEXT for the payload, with no float round trip", () => {
    /*
      The withdraw payload's amount is a String on the server and the
      signature is verified over its exact bytes. This value used to be sent
      as the number, which the server's parse rejected outright; and a number
      this small would print as "1e-8" if anything ever stringified it.
    */
    const r = transferReadiness({ ...base, direction: "to-funding", raw: "0.00000001" });
    expect(r).toMatchObject({ ok: true, text: "0.00000001" });
    expect(transferReadiness({ ...base, raw: ".5" })).toMatchObject({ ok: true, text: "0.5" });
  });

  it("names the missing trading account before the amount is typed", () => {
    // Saves someone filling in a form that could never submit.
    const r = transferReadiness({ ...base, raw: "", hasTradingAccount: false });
    expect(r.ok).toBe(false);
    expect(blockedBecause(r)).toContain("trading account first");
  });

  it("asks for an asset first", () => {
    const r = transferReadiness({ ...base, assetSelected: false });
    expect(r.ok).toBe(false);
    expect(blockedBecause(r)).toContain("Choose an asset");
  });

  it("stays silent about a malformed amount, because the field already says", () => {
    // Two complaints about one input is noise, and they can disagree.
    const r = transferReadiness({ ...base, raw: "abc" });
    expect(r.ok).toBe(false);
    expect(blockedBecause(r)).toBe("");
  });

  it("blocks a move larger than the source balance, naming the number", () => {
    const r = transferReadiness({ ...base, raw: "500" });
    expect(r.ok).toBe(false);
    expect(blockedBecause(r)).toContain("100");
    expect(blockedBecause(r)).toContain("Funding");
  });

  it("checks the OTHER balance for the other direction", () => {
    // 60 is fine against funding's 100 and too much against trading's 50.
    expect(transferReadiness({ ...base, raw: "60" }).ok).toBe(true);
    expect(
      transferReadiness({ ...base, direction: "to-funding", raw: "60" }).ok
    ).toBe(false);
  });

  it("does NOT block when the balance could not be read", () => {
    /*
      Unknown is not zero. Blocking on a failed read would strand a user whose
      funds are perfectly fine, and the chain will reject a genuinely oversized
      move anyway.
    */
    const r = transferReadiness({
      ...base,
      raw: "999999",
      balances: { funding: null, trading: null },
    });
    expect(r.ok).toBe(true);
  });
});

describe("OTHER_DIRECTION", () => {
  it("round-trips", () => {
    expect(OTHER_DIRECTION[OTHER_DIRECTION["to-trading"]]).toBe("to-trading");
  });
});
