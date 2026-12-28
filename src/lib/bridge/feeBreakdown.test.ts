import { copyProblems } from "@/copy/check";
import {
  bridgeCosts,
  gasExplanation,
  gasReadiness,
  groupByPayer,
  type BridgeCostInput,
} from "./feeBreakdown";
import { CHAIN } from "@/config/brand";

/*
 * These assertions read the chain's DISPLAY names from CHAIN rather than
 * spelling them. They were written as literals ("Polkadex", "PDEX") and every
 * one of them broke on the Aksum rename, which is four failures reporting one
 * fact: the copy is allowed to change and the test was pinned to a wordmark.
 *
 * Deriving from the same constant the code uses could make a test vacuous, so
 * these keep asserting the STRUCTURE that must hold - which sentence comes
 * first, that two notes differ, that three distinct payer groups exist - and
 * use CHAIN only for the noun inside it. A sentence that stops naming the chain
 * at all still fails.
 */

/*
 * Ground truth: a first bridge has three costs in three different tokens paid
 * from two different wallets, and the one that ends first bridges is
 *
 *   you need PDEX to receive tokens, and you have no PDEX, because receiving
 *   tokens is what you are trying to do.
 *
 * These assertions are about legibility, not arithmetic. The arithmetic is one
 * multiplication; the failures are all about what a person concludes.
 */

const input = (over: Partial<BridgeCostInput> = {}): BridgeCostInput => ({
  amount: 500,
  assetTicker: "USDC",
  sourceNativeTicker: "ETH",
  relayerFeeRate: 0.0012,
  minPdexForGas: 1.5,
  pdexBalance: 0,
  autoGasEnabled: false,
  ...over,
});

describe("gasReadiness - three answers, not two", () => {
  it("is satisfied when the user already holds enough", () => {
    expect(gasReadiness(2, 1.5, false)).toEqual({ state: "has-gas" });
    expect(gasReadiness(1.5, 1.5, false)).toEqual({ state: "has-gas" });
  });

  it("is satisfied when nothing is required", () => {
    expect(gasReadiness(0, 0, false)).toEqual({ state: "has-gas" });
  });

  it("promises auto-conversion ONLY when it is switched on", () => {
    // The design prototype promised "no extra tap" unconditionally. Promising a
    // mechanism that is not running is how a UI starts lying.
    expect(gasReadiness(0, 1.5, true)).toEqual({ state: "will-auto-convert", needed: 1.5 });
    expect(gasReadiness(0, 1.5, false)).toEqual({
      state: "needs-gas",
      needed: 1.5,
      shortfall: 1.5,
      hasSome: false,
    });
  });

  it("reports the shortfall, not the requirement, for a partial holder", () => {
    // Someone with 0.5 of 1.5 needs 1 more. Telling them "you need 1.5" sends
    // them for more than they do.
    expect(gasReadiness(0.5, 1.5, false)).toEqual({
      state: "needs-gas",
      needed: 1.5,
      shortfall: 1,
      hasSome: true,
    });
  });
});

describe("bridgeCosts", () => {
  it("NEVER renders the unquotable source gas as zero", () => {
    // Zero is a number a user can act on, and it would be wrong. An honest gap
    // beats a confident falsehood - the same rule as never showing a failed
    // read as an empty list.
    const { lines, hasUnquotedCost } = bridgeCosts(input());
    const sourceGas = lines.find((l) => l.payer === "source-wallet");
    expect(sourceGas?.amount).toBeNull();
    expect(sourceGas?.certainty).toBe("quoted-at-signing");
    expect(hasUnquotedCost).toBe(true);
  });

  it("names the token and the payer for every line", () => {
    // "0.0012 USDC" and "~0.0004 ETH" stacked in one column is what makes
    // people think they are being charged twice.
    for (const line of bridgeCosts(input()).lines) {
      expect(line.token).toBeTruthy();
      expect(line.payer).toBeTruthy();
    }
  });

  it("computes what actually arrives", () => {
    const { youReceive } = bridgeCosts(input({ amount: 500, relayerFeeRate: 0.0012 }));
    expect(youReceive).toBeCloseTo(500 - 0.6, 10);
  });

  it("never reports a negative receipt", () => {
    expect(bridgeCosts(input({ amount: 0 })).youReceive).toBe(0);
    expect(bridgeCosts(input({ amount: -5 })).youReceive).toBe(0);
    expect(bridgeCosts(input({ amount: 1, relayerFeeRate: 5 })).youReceive).toBe(0);
  });

  it("HIDES the PDEX line from someone who already holds gas", () => {
    // A line item explaining a problem you do not have is noise, and noise in a
    // fee panel is what teaches people to skip fee panels.
    const withGas = bridgeCosts(input({ pdexBalance: 10 }));
    expect(withGas.lines.some((l) => l.token === "PDEX")).toBe(false);
    expect(withGas.gas.state).toBe("has-gas");
  });

  it("SHOWS the native-token line, with a different note, in each unmet case", () => {
    const auto = bridgeCosts(input({ autoGasEnabled: true }));
    const manual = bridgeCosts(input({ autoGasEnabled: false }));

    const autoLine = auto.lines.find((l) => l.token === CHAIN.nativeSymbol);
    const manualLine = manual.lines.find((l) => l.token === CHAIN.nativeSymbol);

    expect(autoLine?.note).toMatch(/from .*send|taken from|comes from/i);
    expect(manualLine?.note).toContain("do not hold any");
    expect(autoLine?.note).not.toBe(manualLine?.note);
  });
});

describe("gasExplanation - the sentence that decides whether someone gives up", () => {
  it("says nothing to someone who already has gas", () => {
    expect(gasExplanation({ state: "has-gas" }, "USDC")).toBeNull();
  });

  it("explains WHY before the remedy, and ends with nothing to do", () => {
    const msg = gasExplanation({ state: "will-auto-convert", needed: 1.5 }, "USDC")!;
    expect(msg).toContain(
      `${CHAIN.name} charges network fees in ${CHAIN.nativeSymbol}`,
    );
    expect(msg.toLowerCase()).toContain("nothing to do");
  });

  it("does not offer false comfort when it genuinely blocks", () => {
    const msg = gasExplanation(
      { state: "needs-gas", needed: 1.5, shortfall: 1.5, hasSome: false },
      "USDC"
    )!;
    // Names the problem, then the way out. No "don't worry".
    expect(msg).toContain("you hold none");
    expect(msg.toLowerCase()).not.toContain("nothing to do");
  });

  it("NEVER names a faucet - MM launches on mainnet, where there is none", () => {
    // Pointing someone at a facility that does not exist is worse than
    // admitting the problem. This assertion is the guard on that.
    const msg = gasExplanation(
      { state: "needs-gas", needed: 1.5, shortfall: 1.5, hasSome: false },
      "USDC"
    )!;
    expect(msg.toLowerCase()).not.toContain("faucet");
    expect(msg.toLowerCase()).not.toContain("testnet");
  });

  it("says bridging the asset will NOT produce the gas it needs", () => {
    // The closed loop, stated. Without the auto-swap a first-time mainnet user
    // has no way in at all, and the sentence should not pretend otherwise.
    const msg = gasExplanation(
      { state: "needs-gas", needed: 1.5, shortfall: 1.5, hasSome: false },
      "USDC"
    )!;
    expect(msg).toContain("will not produce it");
  });

  it("names the asset being bridged, so the sentence is about THIS transfer", () => {
    const msg = gasExplanation({ state: "needs-gas", needed: 1.5, shortfall: 1.5, hasSome: false }, "WETH")!;
    expect(msg).toContain("WETH");
  });
});

describe("groupByPayer", () => {
  it("separates the two wallets, so they are not read as one bill", () => {
    const groups = groupByPayer(bridgeCosts(input()).lines);
    const headings = groups.map((g) => g.heading);
    expect(headings).toContain("Paid from your wallet");
    expect(headings).toContain("Taken from the amount");
    expect(headings).toContain(`Paid on ${CHAIN.name}`);
  });

  it("omits a group with no lines rather than showing an empty heading", () => {
    const groups = groupByPayer(bridgeCosts(input({ pdexBalance: 10 })).lines);
    expect(groups.map((g) => g.payer)).not.toContain("polkadex-account");
  });

  it("keeps a stable order: your wallet, the amount, then Polkadex", () => {
    // Chronological order of what the user experiences, not alphabetical.
    const groups = groupByPayer(bridgeCosts(input()).lines);
    expect(groups.map((g) => g.payer)).toEqual([
      "source-wallet",
      "from-the-amount",
      "polkadex-account",
    ]);
  });
});

it("keeps an unread wallet balance unknown while still quoting the route", () => {
  const costs = bridgeCosts(input({ pdexBalance: null }));
  expect(costs.gas).toEqual({ state: "unknown" });
  expect(gasExplanation(costs.gas, "ETH")).toBe("Check your wallet balance for network fees.");
  expect(costs.lines.some(line => line.payer === "polkadex-account")).toBe(false);
  expect(costs.lines.some(line => line.payer === "from-the-amount")).toBe(true);
  expect(gasReadiness(null, 0, false)).toEqual({ state: "has-gas" });
});

it.each([0.5, 1e-18])("explains that a wallet with part of the fee reserve (%s) needs a top-up", balance => {
  const costs = bridgeCosts(input({ pdexBalance: balance }));
  const fee = costs.lines.find(line => line.payer === "polkadex-account");
  expect(fee?.note).toBe(`You have some ${CHAIN.nativeSymbol}. This wallet needs more for fees.`);
  expect(gasExplanation(costs.gas, "ETH")).toBe(
    `Move more ${CHAIN.nativeSymbol} to your ${CHAIN.name} wallet before you send.`,
  );
});

describe("bridge fee guidance", () => {
  it.each([
    [null, false], [0, false], [0.5, false], [2, false], [0, true], [0.5, true],
  ] as const)("uses plain language with balance %s and conversion %s", (pdexBalance, autoGasEnabled) => {
    const costs = bridgeCosts(input({ pdexBalance, autoGasEnabled }));
    const text = [
      ...groupByPayer(costs.lines).map(group => group.heading),
      ...costs.lines.flatMap(line => [line.label, line.note]),
      gasExplanation(costs.gas, "USDC"),
    ];
    for (const message of text) {
      if (message) expect.soft(copyProblems(message), message).toEqual([]);
    }
  });

  it("avoids sending someone with no fee coin back through the blocked bridge", () => {
    const message = gasExplanation(gasReadiness(0, 1.5, false), "USDC")!;
    expect(message).toContain("1.5 " + CHAIN.nativeSymbol);
    expect(message).toContain("USDC");
    expect(message).not.toContain("Bridge " + CHAIN.nativeSymbol + " first");
    expect(message).toMatch(/send|move/i);
    expect(message).toContain(CHAIN.name);
  });

  it("does not claim an empty wallet when conversion is enabled for a partial balance", () => {
    const message = gasExplanation(gasReadiness(0.5, 1.5, true), "USDC")!;
    expect(message).not.toMatch(/do not hold any|hold none/i);
    expect(message).toContain(CHAIN.nativeSymbol);
  });
});

it("keeps the source coin, rate and network distinct in the fee labels", () => {
  const { lines } = bridgeCosts(input({ sourceNativeTicker: "eth" }));
  expect(lines.map(line => line.label)).toEqual([
    "Network fee in ETH", "Bridge fee (0.12%)", CHAIN.name + " network fee",
  ]);
});

it.each([0, 0.5, 500, 1e-18])("takes nothing from %s and names no bridge fee when there is none (#413)", amount => {
  for (const pdexBalance of [0, 10, null]) {
    const costs = bridgeCosts(input({ amount, relayerFeeRate: 0, pdexBalance }));
    expect(costs.youReceive).toBe(amount);
    expect(costs.lines.some(line => line.payer === "from-the-amount")).toBe(false);
    expect(costs.lines[0].payer).toBe("source-wallet");
  }
});

describe("the bridge's own fee (#418)", () => {
  const line = (bridgeFee?: number | null) => bridgeCosts(input({ relayerFeeRate: 0, bridgeFee })).lines.find(l => l.label === "Bridge fee");
  it("is paid on top, from the wallet that sends, in the coin that is sent", () => {
    expect(line(1)).toMatchObject({ amount: 1, token: "USDC", payer: "source-wallet", certainty: "known" });
    expect(bridgeCosts(input({ relayerFeeRate: 0, bridgeFee: 1 })).youReceive).toBe(500);
  });
  it("is said to be unknown before it is read, never zero", () => {
    expect(line(null)).toMatchObject({ amount: null, certainty: "read-before-sending" });
  });
  it.each([0, undefined])("has no line when it is %s", fee => expect(line(fee)).toBeUndefined());
});
