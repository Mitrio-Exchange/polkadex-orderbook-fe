import { copyProblems } from "@/copy/check";
import { describe, expect, it } from "vitest";

import {
  bridgeCapacity,
  maxMovable,
  remainingAfter,
  transferCapacity,
} from "./capacity";

// The existential deposit and the symbol come from the chain and VENUE_NATIVE_SYMBOL. 1 is the
// figure of the chain where 5.11 was found, and keeps these cases readable.
const base = {
  isNative: true,
  sourceBalance: 10,
  nativeBalance: 10,
  fee: 0.0128,
  spendingFromFunding: true,
  existential: 1,
  symbol: "Unit",
};

const blocked = (c: ReturnType<typeof transferCapacity>): string => {
  if (c.movable) throw new Error("expected it to be blocked, but it was movable");
  return c.reason;
};

describe("the new user holding exactly the existential deposit", () => {
  it("names the existential deposit, NOT the fee", () => {
    /*
      UX learnings 5.11. A user holding exactly 1 PDEX was told "your balance is
      not enough to pay the fee" while the fee was 0.0128 and easily payable.
      What they could not do was keep the 1 PDEX the chain requires. The app
      named the wrong constraint to the one person guaranteed to hit it.
    */
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 1, nativeBalance: 1 })
    );

    expect(reason).toContain("must keep 1 Unit");
    // The lie: fee-only phrasing.
    expect(reason).not.toMatch(/^Your balance is not enough to pay the fee/);
  });

  it("says the number that would work", () => {
    // "Add about X" is actionable; "not enough" is not.
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 1, nativeBalance: 1 })
    );
    expect(reason).toContain("Add about");
  });
});

describe("transferCapacity", () => {
  it("reserves the existential deposit plus the fee when spending from funding", () => {
    const c = transferCapacity({ ...base, sourceBalance: 10, fee: 0.0128 });
    expect(c).toEqual({ movable: true, max: 8.9872 });
  });

  it("reserves only the fee when the funding account is not the source", () => {
    // Trading balance is off chain; nothing there needs to stay above ED.
    const c = transferCapacity({ ...base, spendingFromFunding: false, sourceBalance: 10 });
    expect(c.movable && c.max).toBe(9.9872);
  });

  it("lets a non-native asset move in full", () => {
    // Moving another asset does not touch the native token that keeps the account alive.
    const c = transferCapacity({
      ...base,
      isNative: false,
      sourceBalance: 250,
      nativeBalance: 5,
    });
    expect(c.movable && c.max).toBe(250);
  });

  it("blocks a non-native move when there is no native token for the fee, and says so", () => {
    /*
      Q1a came back No - there is no conversion pool - so a fee cannot be paid
      in the asset being moved. The message has to name the native token, not
      talk about the asset.
    */
    const reason = blocked(
      transferCapacity({ ...base, isNative: false, sourceBalance: 250, nativeBalance: 0 })
    );
    expect(reason).toContain("Unit in your funding account for the network fee");
    expect(reason).toContain("You have 0");
  });

  it("checks the fee before the amount, so the message is about the right thing", () => {
    // Both constraints fail here. The one to name is the one the user must fix
    // first, and no amount of reducing the transfer fixes a missing fee.
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 0.5, nativeBalance: 0.001 })
    );
    expect(reason).toContain("network fee");
  });

  it("does NOT block when the source balance could not be read", () => {
    const c = transferCapacity({ ...base, sourceBalance: null });
    expect(c).toEqual({ movable: true, max: null });
  });

  it("does not block on an unknown native balance either", () => {
    const c = transferCapacity({ ...base, nativeBalance: null });
    expect(c.movable).toBe(true);
  });

  it("says something useful for an asset the user does not hold", () => {
    const reason = blocked(
      transferCapacity({ ...base, isNative: false, sourceBalance: 0 })
    );
    expect(reason).toContain("none of this asset");
  });

  it("trims floating-point noise off the maximum, in both directions", () => {
    /*
      Two failure modes, and plain flooring only fixes one.

      Over: an amount one unit above the balance is rejected by the chain.
      Under: `0.148 - 0.004` is 0.14399999999999998, so flooring alone gives
      0.14399999 - a unit short, and a Max button showing that reads as broken.
    */
    const c = transferCapacity({ ...base, sourceBalance: 9 });
    expect(String(c.movable && c.max)).not.toContain("999999");

    const b = bridgeCapacity({
      assetIsGasCurrency: true,
      assetBalance: 0.148,
      gasBalance: 0.148,
      gas: 0.004,
    });
    expect(b.movable && b.max).toBe(0.144);
  });

  it("keeps the existential deposit it is given and names the symbol it is given", () => {
    // The venue testnet's: 10^9 units of a 12-decimal token.
    const c = transferCapacity({ ...base, existential: 0.001, symbol: "VEN", sourceBalance: 10 });
    expect(c).toEqual({ movable: true, max: 9.9862 });
    const reason = blocked(transferCapacity({ ...base, existential: 0.001, symbol: "VEN", sourceBalance: 0.01 }));
    expect(reason).toContain("must keep 0.001 VEN to stay open");
  });

  it("offers no native maximum from funding before the chain has given its existential deposit", () => {
    // Null is not zero: a zero ED would offer the whole balance and the chain would reap the account.
    expect(transferCapacity({ ...base, existential: null, sourceBalance: 10 })).toEqual({ movable: true, max: null });
    expect(blocked(transferCapacity({ ...base, existential: null, sourceBalance: 0 }))).toContain("none of this asset");
    // Neither another asset nor the trading side keeps it, so both still have a maximum.
    expect(transferCapacity({ ...base, existential: null, isNative: false, sourceBalance: 250 })).toEqual({ movable: true, max: 250 });
    expect(transferCapacity({ ...base, existential: null, spendingFromFunding: false, sourceBalance: 10 })).toEqual({ movable: true, max: 9.9872 });
    expect(transferCapacity({ ...base, existential: null, fee: null, sourceBalance: 10 })).toEqual({ movable: true, max: null });
  });
});

describe("maxMovable", () => {
  it("agrees with the validation, so a Max button cannot argue with the form", () => {
    /*
      If Max filled in the raw balance, pressing it would produce an amount the
      form rejects - the app arguing with itself. Same class as the two
      components with two versions of one fee.
    */
    const input = { ...base, sourceBalance: 10 };
    const max = maxMovable(input);
    const c = transferCapacity(input);
    expect(max).toBe(c.movable ? c.max : null);
  });

  it("is null when nothing can be moved", () => {
    expect(maxMovable({ ...base, sourceBalance: 1, nativeBalance: 1 })).toBeNull();
  });
});


describe("bridgeCapacity", () => {
  it("subtracts gas when the bridged asset IS the gas currency", () => {
    /*
      THE LIVE BUG. MM's bridge had Max doing setAmount(String(balance)) and a
      check of amount > balance. For native ETH those are the same balance gas
      comes from, so Max produced an amount that PASSED validation and failed on
      chain - the handover's exact case.
    */
    const c = bridgeCapacity({
      assetIsGasCurrency: true,
      assetBalance: 0.148,
      gasBalance: 0.148,
      gas: 0.004,
    });
    expect(c).toEqual({ movable: true, max: 0.144 });
  });

  it("lets a non-gas asset move in full", () => {
    // The USDC route, where the omission was invisible.
    const c = bridgeCapacity({
      assetIsGasCurrency: false,
      assetBalance: 250,
      gasBalance: 0.05,
      gas: 0.004,
    });
    expect(c.movable && c.max).toBe(250);
  });

  it("blocks a non-gas asset when there is no gas, naming the gas balance", () => {
    const c = bridgeCapacity({
      assetIsGasCurrency: false,
      assetBalance: 250,
      gasBalance: 0,
      gas: 0.004,
    });
    expect(c.movable).toBe(false);
    const reason = blocked(c);
    expect(reason).toContain("0.004");
    expect(reason).toMatch(/network fee/i);
    expect(reason).toMatch(/move|add|send/i);
    expect(copyProblems(reason)).toEqual([]);
  });

  it("says gas comes from the same balance when native and there is nothing spare", () => {
    const c = bridgeCapacity({
      assetIsGasCurrency: true,
      assetBalance: 0.001,
      gasBalance: 0.001,
      gas: 0.004,
    });
    expect(c.movable).toBe(false);
    expect(c.movable || c.reason).toContain("same balance");
  });

  it("offers NO maximum for the gas currency when gas cannot be quoted", () => {
    /*
      THE ERROR SELF-REVIEW CAUGHT. My first version returned the full balance
      here, which is known to fail: gas leaves this same balance, so bridging all
      of it leaves nothing to pay with. And the value I had been passing as `gas`
      was the relayer fee - a different cost, deducted from the amount rather
      than from this balance.

      Unquotable means unquotable. Offering a figure we know is wrong is worse
      than offering none.
    */
    const c = bridgeCapacity({
      assetIsGasCurrency: true,
      assetBalance: 1,
      gasBalance: 1,
      gas: null,
    });
    expect(c).toEqual({ movable: true, max: null });
  });

  it("still allows the full balance of a NON-gas asset without a quote", () => {
    // Gas leaves a different balance, so nothing here needs reserving and the
    // wallet reports its own shortfall accurately.
    const c = bridgeCapacity({
      assetIsGasCurrency: false,
      assetBalance: 250,
      gasBalance: null,
      gas: null,
    });
    expect(c).toEqual({ movable: true, max: 250 });
  });

  it("does not block on an unknown balance", () => {
    const c = bridgeCapacity({
      assetIsGasCurrency: true,
      assetBalance: null,
      gasBalance: null,
      gas: 0.004,
    });
    expect(c).toEqual({ movable: true, max: null });
  });
});

describe("remainingAfter", () => {
  it("subtracts what leaves and NOT the reserve that stays", () => {
    /*
      UX learnings 7.7. OFE computed `balance - fee - existential` and omitted
      the amount entirely. Two errors pointing opposite ways, partly cancelling,
      which is why it passed review and needed two reports to characterise.
    */
    expect(remainingAfter({ balance: 10, amountLeaving: 5, costLeaving: 0.02 })).toBe(4.98);
  });

  it("is NOT the same as the capacity calculation", () => {
    // Sufficiency and remainder are different questions. Deriving one from the
    // other is the mistake.
    const capacity = transferCapacity({
      isNative: true,
      sourceBalance: 10,
      nativeBalance: 10,
      fee: 0.02,
      spendingFromFunding: true,
      existential: 1,
      symbol: "Unit",
    });
    const remaining = remainingAfter({ balance: 10, amountLeaving: 5, costLeaving: 0.02 });

    expect(capacity.movable && capacity.max).toBe(8.98);
    expect(remaining).toBe(4.98);
    expect(remaining).not.toBe(capacity.movable ? capacity.max : null);
  });

  it("does not subtract a cost that is paid from another balance", () => {
    // Bridging USDC: gas leaves the ETH balance, not this one.
    expect(remainingAfter({ balance: 250, amountLeaving: 100, costLeaving: 0 })).toBe(150);
  });

  it("passes an unknown balance through", () => {
    expect(remainingAfter({ balance: null, amountLeaving: 1, costLeaving: 0 })).toBeNull();
  });
});

describe("no fee quote - the state that used to be impossible to express", () => {
  /*
    `fee` was a plain number, so the form passed a hardcoded 0.02 (E17-S13).
    Wiring the real quote introduces a state that constant never had: the chain
    has not answered. `useTransactionFee` reports that state as `fee: 0`, and 0
    reserves nothing, so the naive wiring turns "unknown" into "free" and offers
    the whole balance as the maximum.

    These pin the direction of the error. Understating capacity is a nuisance.
    Overstating it hands someone a Max button that always fails on chain.
  */

  it("offers NO maximum for a native asset, rather than the whole balance", () => {
    const c = transferCapacity({ ...base, fee: null, sourceBalance: 10 });
    expect(c.movable).toBe(true);
    // The critical assertion: null, not 10. A number here is the bug.
    expect(c.movable && c.max).toBeNull();
  });

  it("still blocks a funding account at the existential deposit", () => {
    // The ED is a chain constant, not a quote, so this stays knowable and the
    // 5.11 message is still the right one to give.
    const msg = blocked(
      transferCapacity({ ...base, fee: null, sourceBalance: base.existential })
    );
    expect(msg).toContain(String(base.existential));
    expect(msg).toContain(base.symbol);
    // Must not invent a fee figure it does not have.
    expect(msg).not.toContain("0.02");
    expect(msg.toLowerCase()).not.toContain("fee");
  });

  it("moves a NON-native asset in full, because the fee leaves another balance", () => {
    // Same position bridgeCapacity takes when gas comes from elsewhere: do not
    // strand someone over a quote that is irrelevant to this balance.
    const c = transferCapacity({
      ...base,
      isNative: false,
      fee: null,
      sourceBalance: 250,
    });
    expect(c).toEqual({ movable: true, max: 250 });
  });

  it("says there is nothing to move when a NON-native balance is zero", () => {
    expect(
      blocked(
        transferCapacity({ ...base, fee: null, isNative: false, sourceBalance: 0 })
      )
    ).toContain("none of this asset");
  });

  it("gives a zero NATIVE balance the same ED message as a quoted fee would", () => {
    /*
      My first version of this test expected "none of this asset" here, and it
      was wrong: with a quoted fee, a native balance of 0 spending from funding
      already returns the existential-deposit message, because 0 is below the
      1 the account must keep. The null branch has to agree with the quoted
      branch or the message a user sees would change depending on whether a
      network call happened to have come back yet.
    */
    const withQuote = blocked(transferCapacity({ ...base, sourceBalance: 0 }));
    const noQuote = blocked(transferCapacity({ ...base, fee: null, sourceBalance: 0 }));
    expect(noQuote).toContain(String(base.existential));
    expect(withQuote).toContain(String(base.existential));
    // Not identical - the quoted one can also name the fee - but both must name
    // the constraint that actually bound.
    expect(noQuote).toContain("stay open");
    expect(withQuote).toContain("stay open");
  });

  it("keeps unknown balance meaning unknown, not blocked", () => {
    const c = transferCapacity({ ...base, fee: null, sourceBalance: null });
    expect(c).toEqual({ movable: true, max: null });
  });

  it("maxMovable gives null, so a Max button has nothing to fill in", () => {
    expect(maxMovable({ ...base, fee: null })).toBeNull();
  });

  it("does NOT silently behave like a zero fee", () => {
    // The whole point, stated as a comparison. If these ever agree, the null
    // branch has been lost and the dangerous default is back.
    const unknown = transferCapacity({ ...base, fee: null, sourceBalance: 10 });
    const free = transferCapacity({ ...base, fee: 0, sourceBalance: 10 });
    expect(unknown.movable && unknown.max).toBeNull();
    expect(free.movable && free.max).toBe(9);
    expect(unknown).not.toEqual(free);
  });

  it("trading -> funding needs no ED reserve, but still offers no maximum", () => {
    // Not spending from the account that must stay alive, so the ED does not
    // apply - but the fee and the amount still share a balance.
    const c = transferCapacity({
      ...base,
      fee: null,
      spendingFromFunding: false,
      sourceBalance: 10,
    });
    expect(c.movable).toBe(true);
    expect(c.movable && c.max).toBeNull();
  });
});

it.each([true, false])("offers a choice when the bridge balance is empty, native %s", assetIsGasCurrency => {
  const reason = blocked(bridgeCapacity({ assetIsGasCurrency, assetBalance: 0, gasBalance: null, gas: null }));
  expect(reason).toMatch(/choose.*coin|add.*coin/i);
  expect(copyProblems(reason)).toEqual([]);
});
