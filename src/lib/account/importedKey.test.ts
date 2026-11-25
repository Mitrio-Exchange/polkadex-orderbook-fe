// @vitest-environment node
import { describe, expect, it } from "vitest";
import { importedKeyLimits } from "./importedKey";

// Real addresses: the check compares account bytes, never an SS58 spelling.
const KEY = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const KEY_OTHER_SPELLING = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
const OTHER = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const scope = { markets: ["native_local:7"], perOrder: "1000000000", rolling: "5000000000", expiresAt: "649000" };
const snapshot = { main: OTHER, block: "1000", maxProxies: 3, dailyWindow: "7200", devices: [{ address: KEY, scope }] };

/*
  Review 2026-11-18, 3.2 S6: an imported key may have wider or older limits than
  a new one. Its limits come from the chain before it is stored, or the user is
  told they are not known.
*/
describe("an imported key's limits", () => {
  it("are the chain's limits when the key is linked to the chosen wallet", () => {
    expect(importedKeyLimits({ address: KEY_OTHER_SPELLING, main: OTHER, snapshot, failed: false }))
      .toEqual({ state: "known", scope });
  });

  it("are not known when the key is not linked to the chosen wallet", () => {
    expect(importedKeyLimits({ address: OTHER, main: OTHER, snapshot, failed: false }))
      .toEqual({ state: "unknown", why: "not_linked" });
  });

  it("are not known when no wallet is chosen yet", () => {
    expect(importedKeyLimits({ address: KEY, main: "", snapshot: undefined, failed: false }))
      .toEqual({ state: "unknown", why: "no_wallet" });
  });

  it("are not known when the chain read failed, even with an older read at hand", () => {
    expect(importedKeyLimits({ address: KEY, main: OTHER, snapshot, failed: true }))
      .toEqual({ state: "unknown", why: "read_failed" });
  });

  it("are still being checked while the first read runs", () => {
    expect(importedKeyLimits({ address: KEY, main: OTHER, snapshot: undefined, failed: false }))
      .toEqual({ state: "checking" });
  });

  it("are still being checked while a read for another wallet is all there is", () => {
    // The chosen wallet changed and its own read has not come back yet.
    expect(importedKeyLimits({ address: KEY, main: KEY, snapshot, failed: false }))
      .toEqual({ state: "checking" });
  });

  /*
    Review of sprint 4 (medium): a key with no limits at all counted as "known"
    and needed no tick. It is the widest key there is, so it is its own state
    and the screen asks for the same explicit confirmation.
  */
  it("are none at all for a key the chain lists with no scope", () => {
    const open = { ...snapshot, devices: [{ address: KEY, scope: null }] };
    expect(importedKeyLimits({ address: KEY, main: OTHER, snapshot: open, failed: false }))
      .toEqual({ state: "unlimited" });
  });

  it("are none at all for a scope with every market, no caps and no end", () => {
    const open = { ...snapshot, devices: [{ address: KEY, scope: { markets: [], perOrder: null, rolling: null, expiresAt: null } }] };
    expect(importedKeyLimits({ address: KEY, main: OTHER, snapshot: open, failed: false }))
      .toEqual({ state: "unlimited" });
  });

  it("are known when any one limit is set, even with every market", () => {
    // Positive twin of the two above: one cap is a limit.
    const capped = { markets: [], perOrder: "5", rolling: null, expiresAt: null };
    const open = { ...snapshot, devices: [{ address: KEY, scope: capped }] };
    expect(importedKeyLimits({ address: KEY, main: OTHER, snapshot: open, failed: false }))
      .toEqual({ state: "known", scope: capped });
  });

  it("are not known for an address that is not an account", () => {
    expect(importedKeyLimits({ address: "not-an-address", main: OTHER, snapshot, failed: false }))
      .toEqual({ state: "unknown", why: "not_linked" });
  });
});
