import { SETUP_REVIEW as S } from "@/copy/setupReview";\nimport { describe, expect, it } from "vitest";

import {
  canSignHere,
  classifyTradingAccounts,
  usableTradingAccounts,
} from "./tradingAccounts";

const pair = (address: string, name?: string) => ({ address, meta: { name } });

describe("classifyTradingAccounts", () => {
  it("marks an account usable only when the key is HERE, not merely registered", () => {
    /*
      THE REPORTED BUG. A trading account created in MM showed up in OFE,
      was selectable, and could not sign - the chain knows the registration,
      but the private key never left the browser that generated it.
    */
    const [entry] = classifyTradingAccounts({
      registered: ["5Trade"],
      localPairs: [],
    });

    expect(entry.state).toBe("elsewhere");
    expect(entry.state).not.toBe("usable");
  });

  it("tells the user where the key is and how to get it here", () => {
    const [entry] = classifyTradingAccounts({
      registered: ["5Trade"],
      localPairs: [],
    });

    // Asserts the SHAPE of the note - it names where the key is and what to do
    // - without pinning the sentence, which would break on any rewording.
    expect(entry.note).toBe(S.keyElsewhere);
    expect(entry.note).toContain("another browser");
    expect(entry.note).toMatch(/backup file/i);
    expect(String(entry.note).length).toBeGreaterThan(20);
  });

  it("is usable when the chain and the local keyring agree", () => {
    const [entry] = classifyTradingAccounts({
      registered: ["5Trade"],
      localPairs: [pair("5Trade", "My trading account")],
    });

    expect(entry).toEqual({
      address: "5Trade",
      name: "My trading account",
      state: "usable",
    });
  });

  it("surfaces a local key the chain does not know about", () => {
    // useAddProxyAccount stores the key only AFTER the extrinsic, but a failed
    // registration or a restored backup can still leave one. In a plain list of
    // local keys it looks identical to a working account.
    const entries = classifyTradingAccounts({
      registered: [],
      localPairs: [pair("5Orphan")],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0].state).toBe("unregistered");
    expect(entries[0].note).toBe(S.keyNotReady);
    expect(entries[0].note).toMatch(/set up|choose/i);
    expect(entries[0].note).not.toMatch(/on chain/i);
  });

  it("reports every account exactly once across the three states", () => {
    const entries = classifyTradingAccounts({
      registered: ["5Usable", "5Elsewhere"],
      localPairs: [pair("5Usable"), pair("5Orphan")],
    });

    expect(entries.map((e) => e.address).sort()).toEqual([
      "5Elsewhere",
      "5Orphan",
      "5Usable",
    ]);
    expect(entries.find((e) => e.address === "5Usable")?.state).toBe("usable");
    expect(entries.find((e) => e.address === "5Elsewhere")?.state).toBe("elsewhere");
    expect(entries.find((e) => e.address === "5Orphan")?.state).toBe("unregistered");
  });

  it("gives every unusable entry something actionable to read", () => {
    const entries = classifyTradingAccounts({
      registered: ["5Elsewhere"],
      localPairs: [pair("5Orphan")],
    });

    for (const e of entries) {
      if (e.state !== "usable") expect(String(e.note).length).toBeGreaterThan(0);
    }
  });

  it("survives nulls, blanks and missing metadata", () => {
    expect(classifyTradingAccounts({ registered: null, localPairs: null })).toEqual([]);
    expect(
      classifyTradingAccounts({ registered: ["", "   ", null], localPairs: [null] })
    ).toEqual([]);

    const [e] = classifyTradingAccounts({
      registered: ["5Trade"],
      localPairs: [{ address: "5Trade" }],
    });
    expect(e.state).toBe("usable");
    expect(e.name).toBeUndefined();
  });
});

describe("usableTradingAccounts", () => {
  it("offers only the ones that can sign", () => {
    const entries = classifyTradingAccounts({
      registered: ["5Usable", "5Elsewhere"],
      localPairs: [pair("5Usable"), pair("5Orphan")],
    });

    expect(usableTradingAccounts(entries).map((e) => e.address)).toEqual(["5Usable"]);
  });
});

describe("canSignHere", () => {
  it("is the write paths' own check, independent of what the UI listed", () => {
    // selectedAddresses.tradeAddress persists across sessions and can name an
    // account this browser has never held. The UI having filtered a list is not
    // evidence about the address actually selected.
    expect(canSignHere("5Trade", [pair("5Trade")])).toBe(true);
    expect(canSignHere("5Trade", [pair("5Other")])).toBe(false);
    expect(canSignHere("5Trade", [])).toBe(false);
    expect(canSignHere(undefined, [pair("5Trade")])).toBe(false);
    expect(canSignHere("", [pair("")])).toBe(false);
  });
});
