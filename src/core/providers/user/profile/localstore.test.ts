import { scopedKey } from "@/config/activeNetwork";
import { describe, it, expect, beforeEach } from "vitest";

import { encodeAddress } from "@polkadot/util-crypto";

import { ACTIVE_ACCOUNT_KEY } from "./constants";
import { getLastUsedAccount, setLastUsedAccount } from "./localstore";

// Generated, not typed: a hand-copied address with one wrong character fails
// its checksum, and isValidAddress then rejects it for reasons unrelated to
// what these tests are about.
const ADDR = encodeAddress(new Uint8Array(32).fill(7));

beforeEach(() => localStorage.clear());

describe("getLastUsedAccount", () => {
  it("round-trips a remembered account", () => {
    setLastUsedAccount({ mainAddress: ADDR, tradeAddress: ADDR });
    expect(getLastUsedAccount()).toEqual({ mainAddress: ADDR, tradeAddress: ADDR });
  });

  it("returns null for nothing stored", () => {
    expect(getLastUsedAccount()).toBeNull();
  });

  it("never throws on corrupt or wrong-shaped storage", () => {
    /*
      It ran a bare JSON.parse from the profile provider's mount effect, so
      this took the app down and left the bad value in place with no screen to
      clear it from.
    */
    for (const raw of ["{not json", "null", '"a string"', "42", "[]"]) {
      localStorage.setItem(scopedKey(ACTIVE_ACCOUNT_KEY), raw);
      expect(() => getLastUsedAccount()).not.toThrow();
      expect(getLastUsedAccount()).toBeNull();
    }
  });

  it("drops invalid addresses but keeps the valid one", () => {
    localStorage.setItem(
      scopedKey(ACTIVE_ACCOUNT_KEY),
      JSON.stringify({ mainAddress: ADDR, tradeAddress: 42 })
    );
    expect(getLastUsedAccount()).toEqual({ mainAddress: ADDR, tradeAddress: "" });
  });
});
