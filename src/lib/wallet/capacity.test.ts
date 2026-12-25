import { copyProblems } from "@/copy/check";
import { describe, expect, it } from "vitest";

import * as capacityModule from "./capacity";
import { bridgeCapacity, remainingAfter } from "./capacity";

const blocked = (c: ReturnType<typeof bridgeCapacity>): string => {
  if (c.movable) throw new Error("expected it to be blocked, but it was movable");
  return c.reason;
};

it("leaves moves between the wallet and the exchange to exactCapacity.ts", () => {
  // One rule, one place (UX learnings 5.11): the older copy here had no caller and could only drift.
  expect(Object.keys(capacityModule).sort()).toEqual(["bridgeCapacity", "remainingAfter"]);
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
    const capacity = bridgeCapacity({ assetIsGasCurrency: true, assetBalance: 10, gasBalance: 10, gas: 0.02 });
    const remaining = remainingAfter({ balance: 10, amountLeaving: 5, costLeaving: 0.02 });

    expect(capacity.movable && capacity.max).toBe(9.98);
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

it.each([true, false])("offers a choice when the bridge balance is empty, native %s", assetIsGasCurrency => {
  const reason = blocked(bridgeCapacity({ assetIsGasCurrency, assetBalance: 0, gasBalance: null, gas: null }));
  expect(reason).toMatch(/choose.*coin|add.*coin/i);
  expect(copyProblems(reason)).toEqual([]);
});

describe("a bridge fee in the coin itself (#418)", () => {
  const usdt = { coin: "USDT", places: 6, assetIsGasCurrency: false, gasBalance: null, gas: null };
  it.each([[5, 1, 4], [5, 0, 5], [0.3, 0.1, 0.2], [1.000001, 1, 0.000001]])("leaves it: %s with a fee of %s", (assetBalance, coinFee, max) => {
    expect(bridgeCapacity({ ...usdt, assetBalance, coinFee })).toEqual({ movable: true, max });
  });
  it.each([1, 0.5])("blocks a balance of %s that the fee uses up, and names the fee", (assetBalance) => {
    const reason = blocked(bridgeCapacity({ ...usdt, assetBalance, coinFee: 1 }));
    expect(reason).toContain("1 USDT");
    expect(copyProblems(reason)).toEqual([]);
  });
  it.each([[2.5, 2.5], [9, 4], [null, 4]])("is also limited by the most that can go: %s", (most, max) => {
    expect(bridgeCapacity({ ...usdt, assetBalance: 5, coinFee: 1, most })).toEqual({ movable: true, max });
  });
  it("still knows no maximum for an unread balance", () => {
    expect(bridgeCapacity({ ...usdt, assetBalance: null, coinFee: 1, most: 2 })).toEqual({ movable: true, max: null });
  });
});
