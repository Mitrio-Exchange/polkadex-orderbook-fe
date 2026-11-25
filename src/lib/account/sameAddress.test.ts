// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sameAddress } from "./sameAddress";

const KEY = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const KEY_POLKADEX = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
const OTHER = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";

describe("comparing two addresses", () => {
  it("matches the same account in two spellings, by its bytes (UX learnings 7.6)", () => {
    expect(sameAddress(KEY, KEY_POLKADEX)).toBe(true);
  });
  it("does not match two accounts", () => {
    expect(sameAddress(KEY, OTHER)).toBe(false);
  });
  it("matches identical text even when it is not an address it can read", () => {
    expect(sameAddress("main", "main")).toBe(true);
    expect(sameAddress("main", "other")).toBe(false);
  });
  it("never matches a missing address", () => {
    expect(sameAddress(undefined, undefined)).toBe(false);
    expect(sameAddress("", "")).toBe(false);
  });
});
