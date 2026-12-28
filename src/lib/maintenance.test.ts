import { SHELL } from "@/copy/shell";
import { describe, it, expect } from "vitest";

import { BRAND } from "@/config/brand";
import { CORE_ENV_KEYS } from "@/config/envKeys";
import {
  isOn,
  maintenanceState,
  reachableDuringMaintenance,
  ALWAYS_REACHABLE,
  DEFAULT_MAINTENANCE_MESSAGE,
} from "./maintenance";

/*
 * This switch is reached for during an incident, by someone in a hurry, and a
 * silent miss is the expensive failure. Two of the tests below are about the
 * key being MISSPELLED in the env file on purpose.
 */

describe("isOn", () => {
  it("accepts what an operator would actually type", () => {
    for (const v of ["true", "TRUE", "True", " true ", "1", "yes", "on", "ON"]) {
      expect(isOn(v)).toBe(true);
    }
  });

  it("treats anything unreadable as OFF", () => {
    /*
      The failure direction is the whole point. An unparseable value must never
      take a working exchange down - a false negative costs a slower response to
      an incident, a false positive is an outage nobody ordered.
    */
    for (const v of ["false", "no", "0", "", "   ", "maybe", null, undefined]) {
      expect(isOn(v)).toBe(false);
    }
  });
});

describe("maintenanceState", () => {
  it("is up by default, including with no config at all", () => {
    expect(maintenanceState({}).down).toBe(false);
    expect(maintenanceState(null).down).toBe(false);
    expect(maintenanceState(undefined).down).toBe(false);
  });

  it("goes down on the MISSPELLED key, which is the one in the env file", () => {
    // `MAINTENACE_MODE`, inherited from OFE so one env file feeds both apps.
    expect(maintenanceState({ MAINTENACE_MODE: "true" }).down).toBe(true);
  });

  it("ALSO goes down on the correctly spelled key", () => {
    /*
      THE TRAP THIS EXISTS FOR. Someone deploying under pressure types
      "MAINTENANCE_MODE" because that is how the word is spelled, sees nothing
      happen, and concludes the feature is broken - at the exact moment they
      needed it. Accepting both is one `||`.
    */
    expect(maintenanceState({ MAINTENANCE_MODE: "true" }).down).toBe(true);
  });

  it("carries the operator's own message when there is one", () => {
    const state = maintenanceState({
      MAINTENACE_MODE: "true",
      UNDER_MAINTENACE: "Back at 14:00 UTC after the runtime upgrade.",
    });
    expect(state).toEqual({
      down: true,
      message: "Back at 14:00 UTC after the runtime upgrade.",
    });
  });

  it("accepts the message under either spelling too", () => {
    const state = maintenanceState({
      MAINTENANCE_MODE: "true",
      UNDER_MAINTENANCE: "Back soon.",
    });
    expect(state).toEqual({ down: true, message: "Back soon." });
  });

  it("falls back to a message that says something useful", () => {
    /*
      Learnings 1.4: say what is known. A blank notice is a claim about nothing.
      An empty or whitespace value means the operator did not write one, not
      that they wanted silence.
    */
    for (const message of [undefined, "", "   "]) {
      const state = maintenanceState({ MAINTENACE_MODE: "true", UNDER_MAINTENACE: message });
      expect(state).toEqual({ down: true, message: DEFAULT_MAINTENANCE_MESSAGE });
    }
  });

  it("tells a stranded user the three things they need", () => {
    // That it is deliberate, that their money is safe, and that there is
    // nothing for them to fix. The last is why people retry for ten minutes.
    expect(DEFAULT_MAINTENANCE_MESSAGE).toContain(BRAND.name);
    expect(DEFAULT_MAINTENANCE_MESSAGE).toMatch(/maintenance/i);
    expect(DEFAULT_MAINTENANCE_MESSAGE).toMatch(/funds/i);
    expect(DEFAULT_MAINTENANCE_MESSAGE).toMatch(/nothing you need to do/i);
    // The exchange can keep running behind this page, so a waiting trade can still fill (#431).
    expect(DEFAULT_MAINTENANCE_MESSAGE).toMatch(/trades that wait can still go through/i);
    expect(DEFAULT_MAINTENANCE_MESSAGE).toBe(SHELL.maintenance(BRAND.name));
  });

  it("ignores a message when the switch is off", () => {
    // Otherwise a leftover UNDER_MAINTENACE from a previous incident would sit
    // in the config looking armed.
    expect(maintenanceState({ UNDER_MAINTENACE: "Back soon." })).toEqual({ down: false });
  });

  it("reads keys the allowlist actually declares", () => {
    /*
      A module reading a key the build never injects is the "config that nothing
      reads" defect pointed the other way: it would be undefined forever and the
      switch would do nothing. Both spellings cannot be asserted here - only the
      env file's own is declared - so this pins the one that must be.
    */
    const declared = CORE_ENV_KEYS.map((k) => k.name);
    expect(declared).toContain("MAINTENACE_MODE");
    expect(declared).toContain("UNDER_MAINTENACE");
  });
});

describe("reachableDuringMaintenance", () => {
  it("lets the legal routes through", () => {
    for (const route of ALWAYS_REACHABLE) {
      expect(reachableDuringMaintenance(route)).toBe(true);
    }
  });

  it("lets their sub-paths through too", () => {
    expect(reachableDuringMaintenance("/legal/terms")).toBe(true);
  });

  it("closes everything that touches funds or the engine", () => {
    for (const route of ["/", "/markets", "/trading/PDEX-USDT", "/wallet", "/wallet/withdraw", "/faucet"]) {
      expect(reachableDuringMaintenance(route)).toBe(false);
    }
  });

  it("does not let a lookalike prefix through", () => {
    // "/legalish" is not "/legal". A startsWith without the separator would
    // open a route nobody listed.
    expect(reachableDuringMaintenance("/legalish")).toBe(false);
    expect(reachableDuringMaintenance("/privacy-settings")).toBe(false);
  });
});
