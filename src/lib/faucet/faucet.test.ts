import { describe, it, expect } from "vitest";

import { copyProblems } from "@/copy/check";
import { CHAIN } from "@/config/brand";
import {
  FAUCET_NETWORKS,
  DEFAULT_FAUCET_NETWORK,
  findFaucetNetwork,
  tokensFor,
  tokenLabel,
  isNativeToken,
  addressProblem,
  primaryAction,
  faucetErrorMessage,
  dripSummary,
  nativeTokenNote,
  remainingCopy,
  EXISTENTIAL_NOTE_AMOUNT,
  type FaucetToken,
} from "./faucet";

/*
 * The faucet is the first screen a new tester reaches, and on testnet it is the
 * only way in. Two things below are not cosmetic:
 *
 *   - the WIRE ids, because a display symbol reaching the service means the
 *     drip fails for the native token and only the native token (learnings 1.9)
 *   - the primary button, because OFE shipped it naming a requirement while
 *     disabled, which reads as a broken faucet (learnings 5.8 row two)
 */

const token = (wire: string): FaucetToken => ({ wire, name: wire });
const SS58 = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const EVM = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

describe("networks", () => {
  it("defaults to the chain's own testnet, not to Sepolia", () => {
    // The default has to be the network most users want, because the other one
    // is a detour through the bridge.
    expect(DEFAULT_FAUCET_NETWORK.id).toBe("polkadex");
  });

  it("resolves a stored id and rejects anything else", () => {
    expect(findFaucetNetwork("sepolia")?.id).toBe("sepolia");
    expect(findFaucetNetwork("polkadex")?.id).toBe("polkadex");
    // A persisted value is user-controlled storage; garbage must not select a
    // network by accident.
    expect(findFaucetNetwork("ethereum")).toBeUndefined();
    expect(findFaucetNetwork(null)).toBeUndefined();
    expect(findFaucetNetwork(undefined)).toBeUndefined();
    expect(findFaucetNetwork("")).toBeUndefined();
  });

  it("names every network and says what arriving there lets you do", () => {
    for (const n of FAUCET_NETWORKS) {
      expect(n.name.length).toBeGreaterThan(0);
      expect(n.purpose.length).toBeGreaterThan(0);
    }
  });
});

describe("tokens carry the wire id, not the display symbol", () => {
  it("sends the engine's asset id for the native token", () => {
    /*
      THE ONE THAT WOULD BREAK IN PRODUCTION AND NOWHERE ELSE. The native token
      is displayed as AKSUM and transmitted as PDEX. A list built from display
      symbols sends "AKSUM" to a faucet that has never heard of it - and only
      that one token fails, so the feature looks fine in testing with USDT.
    */
    const native = tokensFor("polkadex").find(isNativeToken);
    expect(native).toBeDefined();
    expect(native!.wire).toBe(CHAIN.nativeAssetId);
    expect(tokenLabel(native!)).toBe(CHAIN.nativeSymbol);
  });

  it("offers no native token on Sepolia", () => {
    // Sepolia ETH comes from a public Ethereum faucet, not this one. Listing it
    // would be a control that cannot work (learnings 5.8 row three).
    expect(tokensFor("sepolia").some(isNativeToken)).toBe(false);
  });

  it("uses uppercase wire ids with no duplicates", () => {
    for (const network of ["polkadex", "sepolia"] as const) {
      const wires = tokensFor(network).map((t) => t.wire);
      expect(wires).toEqual(wires.map((w) => w.toUpperCase()));
      expect(new Set(wires).size).toBe(wires.length);
    }
  });

  it("leaves non-native tickers untouched", () => {
    expect(tokenLabel(token("USDT"))).toBe("USDT");
  });

  it("does not treat a lookalike as the native token", () => {
    expect(isNativeToken(token("USDT"))).toBe(false);
    expect(isNativeToken(undefined)).toBe(false);
    // Case-insensitive, because the engine is not consistent about casing.
    expect(isNativeToken(token(CHAIN.nativeAssetId.toLowerCase()))).toBe(true);
  });
});

describe("addressProblem", () => {
  it("accepts the right address for each network", () => {
    expect(addressProblem("polkadex", SS58)).toBeNull();
    expect(addressProblem("sepolia", EVM)).toBeNull();
  });

  it("ignores surrounding whitespace, which pasting adds", () => {
    expect(addressProblem("sepolia", `  ${EVM}  `)).toBeNull();
    expect(addressProblem("polkadex", `\n${SS58}\t`)).toBeNull();
  });

  it("asks for an address when there is none", () => {
    expect(addressProblem("polkadex", "")).toMatch(/required/i);
    expect(addressProblem("polkadex", "   ")).toMatch(/required/i);
    expect(addressProblem("polkadex", null)).toMatch(/required/i);
    expect(addressProblem("polkadex", undefined)).toMatch(/required/i);
  });

  it("names the WRONG KIND of address rather than calling it invalid", () => {
    /*
      Learnings 1.3. A valid Ethereum address in the Polkadex field is not
      malformed, and "enter a valid wallet address" sends the user to inspect
      characters that are all correct. The message has to name the mismatch and
      the remedy, which is the network dropdown.
    */
    const onPolkadex = addressProblem("polkadex", EVM);
    expect(onPolkadex).toMatch(/ethereum/i);
    expect(onPolkadex).toMatch(/sepolia/i);

    const onSepolia = addressProblem("sepolia", SS58);
    expect(onSepolia).toMatch(new RegExp(CHAIN.name, "i"));
    expect(onSepolia).toMatch(/0x/);
  });

  it("rejects a malformed EVM address for the right reason", () => {
    // Right prefix, wrong length: genuinely malformed, so say so plainly.
    expect(addressProblem("sepolia", "0x1234")).toMatch(/valid ethereum/i);
    expect(addressProblem("sepolia", `${EVM}00`)).toMatch(/valid ethereum/i);
    // Correct length, non-hex character.
    expect(addressProblem("sepolia", `0x${"z".repeat(40)}`)).not.toBeNull();
  });

  it("rejects a too-short substrate address", () => {
    expect(addressProblem("polkadex", "5Grwva")).toMatch(new RegExp(CHAIN.name, "i"));
  });

  it("is lenient about long substrate-shaped input", () => {
    /*
      Deliberate. A real SS58 check needs util-crypto, which is a large import
      for one field, and the service validates properly. Refusing an address the
      service would have accepted is the worse failure of the two.
    */
    expect(addressProblem("polkadex", "z".repeat(48))).toBeNull();
  });
});

describe("primaryAction", () => {
  const base = {
    token: undefined as FaucetToken | undefined,
    address: "",
    addressError: null as string | null,
    submitting: false,
  };

  it("offers to open the token list rather than sitting disabled", () => {
    /*
      THE DEFECT THIS EXISTS FOR. OFE rendered "Select a token" on a grey
      button, so the primary action named a requirement and did nothing about
      it. Learnings 5.8 row two: show it enabled, and make it PERFORM the step.
    */
    const action = primaryAction(base);
    expect(action.label).toBe("Choose a coin");
    expect(action.kind).toBe("open-token");
  });

  it("offers to focus the address field once a token is chosen", () => {
    const action = primaryAction({ ...base, token: token("USDT") });
    expect(action.kind).toBe("focus-address");
  });

  it("blocks only on a genuine validation failure", () => {
    const action = primaryAction({
      ...base,
      token: token("USDT"),
      address: "nope",
      addressError: "Enter a valid address",
    });
    expect(action.kind).toBe("blocked");
    // The label IS the reason. A blocked button that says "Request tokens"
    // makes the user click to find out why.
    expect(action.label).toBe("Enter a valid address");
  });

  it("blocks while a request is in flight", () => {
    const action = primaryAction({
      ...base,
      token: token("USDT"),
      address: SS58,
      submitting: true,
    });
    expect(action.kind).toBe("blocked");
    expect(action.label).toMatch(/requesting/i);
  });

  it("submits when everything is answered", () => {
    const action = primaryAction({ ...base, token: token("USDT"), address: SS58 });
    expect(action.kind).toBe("submit");
    expect(action.label).toBe("Request test coins");
  });

  it("is never disabled while a step remains that the button could perform", () => {
    /*
      The invariant rather than the instances (learnings 10.2). Every reachable
      state with something still to supply must be actionable; only a bad value
      or an in-flight request may block.
    */
    const states = [
      base,
      { ...base, token: token("USDT") },
      { ...base, token: token("USDT"), address: SS58 },
    ];
    for (const state of states) {
      expect(primaryAction(state).kind).not.toBe("blocked");
    }
  });

  it("treats a whitespace-only address as absent, not as invalid", () => {
    const action = primaryAction({ ...base, token: token("USDT"), address: "   " });
    expect(action.kind).toBe("focus-address");
  });
});

describe("faucetErrorMessage", () => {
  it("reads a real Error", () => {
    expect(faucetErrorMessage(new Error("Rate limited"))).toBe("Rate limited");
  });

  it("reads the shapes that are NOT Errors", () => {
    /*
      Learnings 8.0's companion: the `: Error` annotation is a claim, not a
      check. These are all real shapes - an injected wallet's {code, message},
      a service's {error}, a bare string rejection.
    */
    expect(faucetErrorMessage({ code: 8546, message: "type is not bytes" })).toBe(
      "type is not bytes"
    );
    expect(faucetErrorMessage({ error: "Daily limit reached" })).toBe("Daily limit reached");
    expect(faucetErrorMessage({ reason: "no funds" })).toBe("no funds");
    expect(faucetErrorMessage("plain string")).toBe("plain string");
  });

  it("falls back rather than rendering nothing or [object Object]", () => {
    for (const value of [undefined, null, {}, 42, [], true, new Error("")]) {
      const message = faucetErrorMessage(value);
      expect(message.length).toBeGreaterThan(0);
      expect(message).not.toContain("[object");
      expect(message).not.toBe("undefined");
    }
  });

  it("survives a hostile getter instead of throwing a second time", () => {
    /*
      This runs inside a catch block. An extractor that throws replaces a bad
      message with NO message plus an unhandled rejection - which is exactly the
      4.1 failure, where the code whose job was explaining a failure destroyed
      the explanation.
    */
    const hostile = {
      get message(): string {
        throw new Error("nope");
      },
    };
    expect(() => faucetErrorMessage(hostile)).not.toThrow();
    expect(faucetErrorMessage(hostile).length).toBeGreaterThan(0);
  });

  it("ignores an empty or whitespace message and uses the fallback", () => {
    // An empty string is "the service said nothing", not a message.
    expect(faucetErrorMessage({ message: "   " })).toMatch(/try again/i);
  });
});

describe("dripSummary", () => {
  it("passes the amount through verbatim", () => {
    // Never reformatted. The service's string is the only authority on it.
    const out = dripSummary({ amount: "1.5", token: token("USDT"), network: "polkadex" });
    expect(out.body).toContain("1.5");
    expect(out.body).toContain("USDT");
  });

  it("does not repeat a unit the service already included", () => {
    // "1 USDT USDT" is the naive version of this.
    const out = dripSummary({ amount: "1 USDT", token: token("USDT"), network: "polkadex" });
    expect(out.body).toContain("1 USDT");
    expect(out.body).not.toMatch(/USDT\s+USDT/);
  });

  it("says the amount is unknown rather than printing zero", () => {
    /*
      Learnings 1.5. A missing amount is not zero, and "0 USDT sent" is a claim
      about money that the service never made.
    */
    for (const amount of [undefined, null, "", "   "]) {
      const out = dripSummary({ amount, token: token("USDT"), network: "polkadex" });
      expect(out.body).toMatch(/did not report an amount/i);
      expect(out.body).not.toMatch(/\b0\b/);
    }
  });

  it("names the network in the title, so two drips are distinguishable", () => {
    expect(
      dripSummary({ amount: "1", token: token("USDT"), network: "sepolia" }).title
    ).toMatch(/sepolia/i);
    expect(
      dripSummary({ amount: "1", token: token("USDT"), network: "polkadex" }).title
    ).not.toMatch(/sepolia/i);
  });

  it("uses the display symbol for the native token", () => {
    const out = dripSummary({
      amount: "1",
      token: token(CHAIN.nativeAssetId),
      network: "polkadex",
    });
    expect(out.body).toContain(CHAIN.nativeSymbol);
  });
});

describe("nativeTokenNote", () => {
  it("names the constraint that actually binds, before the request", () => {
    /*
      Learnings 5.11. A tester's entire balance was one 1 PDEX drip; they could
      pay the 0.0128 fee easily and still could not transfer, because the
      existential deposit has to stay behind. The screen blamed the fee. Saying
      this up front is what stops the same afternoon being lost again.
    */
    const note = nativeTokenNote();
    expect(note).toContain(CHAIN.nativeSymbol);
    expect(note).toContain(String(EXISTENTIAL_NOTE_AMOUNT));
    expect(note).toMatch(/fee/i);
    // And the remedy, not just the rule.
    expect(note).toMatch(/more than once|request/i);
  });
});

describe("remainingCopy", () => {
  it("reports what is left, with the limit for context", () => {
    expect(remainingCopy({ remainingToday: 3, dailyLimit: 5 })).toBe(
      "3 more requests today, out of 5."
    );
  });

  it("gets the singular right", () => {
    expect(remainingCopy({ remainingToday: 1, dailyLimit: 5 })).toContain("1 more request today");
  });

  it("says when the allowance is spent, and when it returns", () => {
    const out = remainingCopy({ remainingToday: 0, dailyLimit: 5 });
    expect(out).toMatch(/daily limit/i);
    expect(out).toMatch(/tomorrow/i);
  });

  it("says NOTHING when the service did not report a remainder", () => {
    /*
      Learnings 1.5, the version that matters most here: rendering "0 more
      requests today" because a field was absent tells the user they are rate
      limited when they are not, and the remedy is to wait a day.
    */
    expect(remainingCopy({})).toBeNull();
    expect(remainingCopy({ remainingToday: null })).toBeNull();
    expect(remainingCopy({ remainingToday: undefined, dailyLimit: 5 })).toBeNull();
    expect(remainingCopy({ remainingToday: NaN })).toBeNull();
  });

  it("copes with a missing limit but a known remainder", () => {
    const out = remainingCopy({ remainingToday: 2 });
    expect(out).toContain("2 more requests today");
    expect(out).not.toContain("out of");
  });
});

describe("test coin guidance", () => {
  it("uses the same words for the destination and the fee reserve as the form", () => {
    expect(DEFAULT_FAUCET_NETWORK.purpose).toMatch(/wallet/i);
    expect(DEFAULT_FAUCET_NETWORK.purpose).toMatch(/funds|balance/i);
    expect(nativeTokenNote()).toMatch(/wallet/i);
    for (const text of [...FAUCET_NETWORKS.map(network => network.purpose), nativeTokenNote()]) {
      expect(text).not.toMatch(/funding account|trading account/i);
    }
  });

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1, 6])("does not show a misleading remaining count of %s against a limit of five", remainingToday => {
    expect(remainingCopy({ remainingToday, dailyLimit: 5 })).toBeNull();
  });

  it.each([-1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1])("omits a malformed daily limit of %s", dailyLimit => {
    expect(remainingCopy({ remainingToday: 2, dailyLimit })).toBe("2 more requests today.");
  });

  it("identifies the destination network on both confirmations", () => {
    const coin = token("USDC");
    const local = dripSummary({ amount: "7", token: coin, network: "polkadex" });
    expect(local.title).toContain(CHAIN.name);
    expect(local.title).not.toMatch(/tokens/i);
    expect(dripSummary({ amount: "7", token: coin, network: "sepolia" }).title).toMatch(/Sepolia/);
  });
});

describe("network-specific test coin guidance", () => {
  it("does not accept an incomplete Ethereum paste as a local address", () => {
    expect(addressProblem("polkadex", "0x" + "a".repeat(64))).toBeNull();
    for (const text of ["0x" + "1".repeat(39), "0x" + "g".repeat(40)]) {
      const error = addressProblem("polkadex", text);
      expect(error).toContain(CHAIN.name);
      expect(error).not.toMatch(/switch.*Sepolia/i);
    }
  });
  it("explains which letters are valid in a Sepolia address", () => {
    expect(addressProblem("sepolia", "0x" + "z".repeat(40))).toMatch(/a to f|a-f/i);
  });
  it.each(FAUCET_NETWORKS)("checks readable network guidance for $id using the displayed name", network => {
    const summary = dripSummary({ amount: "1", token: token("USDC"), network: network.id });
    const messages = [summary.title, summary.body, network.purpose, nativeTokenNote(),
      addressProblem(network.id, network.id === "sepolia" ? SS58 : EVM)!];
    for (const text of messages) expect(copyProblems(text), text).toEqual([]);
  });
});
