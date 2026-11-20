// @vitest-environment node
// (jsdom's TextEncoder breaks the SS58 checksum; src/venue's tests run in node for the same reason.)
import { decodeAddress, encodeAddress } from "@polkadot/util-crypto";
import { u8aToHex } from "@polkadot/util";
import { describe, expect, it } from "vitest";

import { accountHex, isHex32 } from "./account";

const ALICE_HEX = "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d";
const ALICE_42 = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const ALICE_88 = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";

describe("accountHex", () => {
  it("reads the gateway's format (42) and Polkadex's (88) as the same key", () => {
    expect(accountHex(ALICE_42)).toEqual({ ok: true, hex: ALICE_HEX });
    expect(accountHex(ALICE_88)).toEqual({ ok: true, hex: ALICE_HEX });
  });

  it("agrees with polkadot.js for keys it did not write", () => {
    for (const seed of [1, 7, 200]) {
      const key = new Uint8Array(32).map((_, i) => (i * seed + seed) % 256);
      for (const prefix of [42, 88]) {
        expect(accountHex(encodeAddress(key, prefix))).toEqual({ ok: true, hex: u8aToHex(key) });
      }
    }
    expect(u8aToHex(decodeAddress(ALICE_88))).toBe(ALICE_HEX);
  });

  it("passes a 32-byte hex key through, lowercased and trimmed", () => {
    expect(accountHex(` ${ALICE_HEX.toUpperCase().replace("0X", "0x")} `)).toEqual({ ok: true, hex: ALICE_HEX });
  });

  it("refuses another network's format, without echoing the input", () => {
    const polkadot = encodeAddress(ALICE_HEX, 0);
    const got = accountHex(polkadot);
    expect(got).toEqual({ ok: false, problem: "address format 0 is not 42 or 88" });
    expect(JSON.stringify(got)).not.toContain(polkadot);
  });

  it.each([
    ["", "not an account"],
    ["0x1234", "not an account"],
    [`${ALICE_HEX}00`, "not an account"],
    ["not an address", "not an account"],
    // One character changed: the checksum no longer matches.
    [ALICE_42.slice(0, -1) + (ALICE_42.endsWith("Y") ? "Z" : "Y"), "address checksum does not match"],
  ])("refuses %j", (input, problem) => {
    expect(accountHex(input)).toEqual({ ok: false, problem });
  });

  it("refuses a short (non 32-byte) address", () => {
    const short = encodeAddress(new Uint8Array([1, 2, 3, 4]), 42);
    expect(accountHex(short).ok).toBe(false);
  });

  it("isHex32 accepts only 32 bytes of hex", () => {
    expect(isHex32(ALICE_HEX)).toBe(true);
    expect(isHex32(ALICE_42)).toBe(false);
    expect(isHex32(ALICE_HEX.slice(0, -2))).toBe(false);
    expect(isHex32(42)).toBe(false);
  });
});
