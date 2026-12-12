import { describe, expect, it } from "vitest";

import { keyElsewhereMessage } from "./backup";
import { gateDecision, signingRoute, tradingKeyMessage, unlockToReadMessage, unlockToSignMessage, otherAccountMessage } from "./signingGate";

describe("signingRoute", () => {
  it("routes to the extension when there is no separate trading account", () => {
    // These users must never see a password prompt from us: there is no key of
    // ours to unlock, and the gate refuses the write instead (see below).
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: "" })).toBe("extension");
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: "   " })).toBe("extension");
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: undefined })).toBe("extension");
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: null })).toBe("extension");
  });

  it("routes to the extension when the trading account IS the main account", () => {
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: "5Main" })).toBe("extension");
  });

  it("routes to the local keypair when a distinct trading account exists", () => {
    expect(signingRoute({ mainAddress: "5Main", tradeAddress: "5Trade" })).toBe("local");
  });

  it("is 'none' with no wallet, not 'extension'", () => {
    // Calling this "extension" would send someone to a prompt that never
    // appears, because there is no extension account to prompt for.
    expect(signingRoute({ mainAddress: "", tradeAddress: "5Trade" })).toBe("none");
    expect(signingRoute({ mainAddress: undefined, tradeAddress: undefined })).toBe("none");
    expect(signingRoute({ mainAddress: "   " })).toBe("none");
  });
});

describe("gateDecision", () => {
  it("refuses a venue write with no trading account, before anything is signed", () => {
    // The extension signs no venue request, so whatever isLocked says, there is
    // no unlock that would let this write through.
    for (const isLocked of [true, false, undefined]) {
      expect(gateDecision({ route: "extension", address: "5Main", isLocked })).toEqual({
        action: "blocked",
        reason: "chooseKey",
        message: tradingKeyMessage(),
      });
    }
  });

  it("names the remedy, and does not send anyone to their wallet to sign", () => {
    expect(tradingKeyMessage()).toMatch(/choose.*key/i);
    expect(tradingKeyMessage()).toMatch(/device|browser/i);
    expect(tradingKeyMessage()).not.toMatch(/approve|extension popup/i);
    expect(unlockToReadMessage()).toMatch(/^Unlock this device/i);
    expect(unlockToReadMessage()).toMatch(/orders.*(funds|balances)/i);
    expect(unlockToSignMessage()).toMatch(/^Unlock this device/i);
    expect(unlockToSignMessage()).not.toBe(unlockToReadMessage());
    expect(otherAccountMessage()).toMatch(/(choose|select|switch).*wallet/i);
    for (const message of [tradingKeyMessage(), unlockToReadMessage(), unlockToSignMessage(), otherAccountMessage()]) {
      expect(message).not.toMatch(/account|signature|\bsign\b|extension/i);
    }
  });

  it("asks for an unlock only on the local route", () => {
    expect(gateDecision({ route: "local", address: "5Trade", isLocked: true })).toEqual({
      action: "unlock",
      address: "5Trade",
    });
  });

  it("proceeds on the local route once unlocked", () => {
    expect(gateDecision({ route: "local", address: "5Trade", isLocked: false })).toEqual({
      action: "proceed",
    });
  });

  it("blocks rather than guessing when the keypair cannot be found", () => {
    // `isLocked` undefined means the keyring had no pair for this address.
    // Treating that as "unlocked" would let the write run straight into the
    // throw it exists to prevent.
    const d = gateDecision({ route: "local", address: "5Trade", isLocked: undefined });
    expect(d.action).toBe("blocked");
    // The wording belongs to backup.ts. This asserts the gate uses it, which is
    // the part signingGate is responsible for.
    expect(d.action === "blocked" && d.message).toBe(keyElsewhereMessage());
  });

  it("does not tell someone to reconnect when the key is in another browser", () => {
    /*
      Reconnecting cannot move a private key between browsers. The old wording
      said "Try reconnecting", which sends a user round a loop that can never
      terminate - the account is registered on chain, so it keeps reappearing
      and keeps failing.
    */
    const d = gateDecision({ route: "local", address: "5Trade", isLocked: undefined });
    const message = d.action === "blocked" ? d.message : "";

    // Reconnecting cannot move a private key between browsers, whatever the
    // wording. That property is asserted here; the sentence itself is
    // backup.test.ts's business.
    expect(message).not.toContain("reconnect");
  });

  it("blocks with a connect message when there is no wallet", () => {
    const d = gateDecision({ route: "none" });
    expect(d.action).toBe("blocked");
    expect(d.action === "blocked" && d.message).toContain("Connect a wallet");
  });

  it("blocks when the local route has no address to unlock", () => {
    const d = gateDecision({ route: "local", address: "", isLocked: true });
    expect(d.action).toBe("blocked");
  });

  it("never returns 'unlock' without an address to unlock", () => {
    // The modal needs an address. A decision that says "unlock" and does not
    // say what would leave the prompt pointing at nothing.
    const cases = [
      { route: "extension" as const, address: "5Main", isLocked: true },
      { route: "none" as const },
      { route: "local" as const, address: "", isLocked: true },
      { route: "local" as const, address: "5Trade", isLocked: false },
    ];
    for (const c of cases) {
      const d = gateDecision(c);
      if (d.action === "unlock") expect(d.address.length).toBeGreaterThan(0);
    }
  });
});

it.each([true, false, undefined])("refuses a blank local key before unlock or write, locked: %s", isLocked => {
  for (const address of ["", "   "]) {
    expect(gateDecision({ route: "local", address, isLocked })).toEqual({
      action: "blocked", reason: "chooseKey", message: tradingKeyMessage(),
    });
  }
});

it("does not treat the same wallet padded with spaces as a separate device key", () => {
  expect(signingRoute({ mainAddress: " 5Main ", tradeAddress: "5Main" })).toBe("extension");
});
it("blocks whitespace even when the caller reports an unlocked key", () => {
  expect(gateDecision({ route: "local", address: "  ", isLocked: false }).action).toBe("blocked");
});
