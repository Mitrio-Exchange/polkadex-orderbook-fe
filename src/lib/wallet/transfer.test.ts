import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import { describe, expect, it } from "vitest";

import {
  OTHER_DIRECTION,
  directionCopy,
  parseDirection,
  sourceBalance,
  transferReadiness,
} from "./transfer";
import { ADD_FUNDS } from "@/copy/addFunds";
import { MOVE_FUNDS } from "@/copy/moveFunds";
import { TERMS } from "@/copy/terms";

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
  it("uses the journey's words, never funding or trading account (PRODUCT.md P1)", () => {
    expect(directionCopy("to-trading")).toMatchObject({ action: TERMS.confirmInWallet, from: TERMS.inWallet, to: TERMS.readyToTrade });
    expect(directionCopy("to-funding")).toMatchObject({ action: TERMS.confirmInWallet, from: TERMS.readyToTrade, to: TERMS.inWallet });
    for (const d of ["to-trading", "to-funding"] as const) {
      const words = JSON.stringify(directionCopy(d)).toLowerCase();
      expect(words).not.toContain("funding");
    }
  });

  it("never lets the two directions read the same", () => {
    const a = directionCopy("to-trading");
    const b = directionCopy("to-funding");
    // The button is the same on purpose: both open the wallet (UX.md 3.2, 3.3).
    expect(a.action).toBe(b.action);
    expect(a.from).not.toBe(b.from);
    expect(a.from).toBe(b.to);
    expect(a.to).toBe(b.from);
  });

  it("describes an accepted withdrawal as a request rather than an arrived balance", () => {
    const msg = directionCopy("to-funding").result;
    expect(msg).toBe(T.requested);
  });

  it("distinguishes network confirmation from the trading update", () => {
    expect(directionCopy("to-trading").result).toBe(T.finalized);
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
    expect(blockedBecause(r)).toBe(ADD_FUNDS.needsDevice);
  });

  it("asks for an asset first", () => {
    const r = transferReadiness({ ...base, assetSelected: false });
    expect(r.ok).toBe(false);
    expect(blockedBecause(r)).toBe(MOVE_FUNDS.chooseCoin);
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
    expect(blockedBecause(r)).toBe(MOVE_FUNDS.haveInWallet("100"));
  });

  it("names the trading balance for a send to the wallet", () => {
    const r = transferReadiness({ ...base, direction: "to-funding", raw: "500" });
    expect(blockedBecause(r)).toBe(MOVE_FUNDS.haveReady("50"));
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
