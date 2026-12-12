import { copyProblems } from "@/copy/check";
import { CHAIN } from "@/config/brand";
import { describe, expect, it } from "vitest";

import {
  apiConnectionLabel,
  apiConnectionStatus,
  apiConnectionTone,
  connectionWarning,
  isApiUnavailable,
  shouldWarnAboutConnection,
} from "./connectionStatus";

describe("apiConnectionStatus", () => {
  it("separates 'still trying' from 'stopped trying'", () => {
    /*
      THE WHOLE POINT. `{connected ? "Connected" : "Connecting"}` puts both of
      these in the same else, so the app says it is connecting when it gave up
      sixty seconds ago. A spinner asks for patience; patience will not help.
    */
    expect(apiConnectionStatus({ connected: false, connecting: true })).toBe("connecting");
    expect(apiConnectionStatus({ connected: false, connecting: false })).toBe("unavailable");
  });

  it("treats connected as connected regardless of the other flag", () => {
    expect(apiConnectionStatus({ connected: true, connecting: false })).toBe("connected");
    expect(apiConnectionStatus({ connected: true, connecting: true })).toBe("connected");
  });

  it("has no state that falls through to a wrong default", () => {
    // The property worth asserting: every combination maps to exactly one
    // status, including the ones the provider should never produce.
    const seen = new Set<string>();
    for (const connected of [true, false, undefined]) {
      for (const connecting of [true, false, undefined]) {
        seen.add(apiConnectionStatus({ connected, connecting }));
      }
    }
    expect([...seen].sort()).toEqual(["connected", "connecting", "unavailable"]);
  });

  it("calls a missing state unavailable rather than connecting", () => {
    // Before the provider mounts we know nothing. Claiming "connecting" would
    // assert an attempt that has not started.
    expect(apiConnectionStatus(undefined)).toBe("unavailable");
    expect(apiConnectionStatus(null)).toBe("unavailable");
    expect(apiConnectionStatus({})).toBe("unavailable");
  });
});

describe("apiConnectionLabel", () => {
  it("says 'No connection', not 'Failed'", () => {
    // WsProvider keeps retrying, so a session can recover without a reload.
    // "Failed" tells the user to give up when the software has not.
    const label = apiConnectionLabel("unavailable");
    expect(label).toBe("No connection");
    expect(label).not.toContain("Failed");
    expect(label).not.toContain("Error");
  });
});

describe("apiConnectionTone", () => {
  it("reserves danger for the state that needs a human", () => {
    // Connecting is normal for the first seconds of every load. Colouring it
    // red teaches people that red means nothing.
    expect(apiConnectionTone("connecting")).toBe("attention");
    expect(apiConnectionTone("unavailable")).toBe("danger");
    expect(apiConnectionTone("connected")).toBe("success");
  });
});

describe("shouldWarnAboutConnection", () => {
  it("does not interrupt during a normal page load", () => {
    // A banner on every visit is a banner people stop seeing, which means it is
    // absent on the visit that matters.
    expect(shouldWarnAboutConnection({ connected: false, connecting: true })).toBe(false);
    expect(shouldWarnAboutConnection({ connected: true })).toBe(false);
  });

  it("warns once the attempt has ended without success", () => {
    expect(shouldWarnAboutConnection({ connected: false, connecting: false })).toBe(true);
    expect(isApiUnavailable({ connected: false, connecting: false })).toBe(true);
  });
});

describe("connectionWarning", () => {
  it("says what it means for the user's money, not what the socket did", () => {
    const text = connectionWarning();
    // An unavailable connection can also mean a failed identity check.
    expect(text).toMatch(/prices.*(old|stale|out of date)/i);
    expect(text).toMatch(/check (your )?(internet|connection|network)/i);
    expect(text).not.toMatch(/unaffected|still retrying/i);
    // Never the internals.
    expect(text).not.toContain("WebSocket");
    expect(text).not.toContain("RPC");
  });

  it("names the chain from CHAIN, not a typed literal (review 2026-11-18, 2.4)", () => {
    expect(connectionWarning()).toContain(`${CHAIN.name} network`);
  });
});

it("checks the displayed network warning for readability and explains new trades", () => {
  const text = connectionWarning();
  expect(copyProblems(text)).toEqual([]);
  expect(text).toMatch(/(cannot|can.t|wait).*trade/i);
  expect(text).toMatch(/Funds.*History/);
});

it("asks people to wait before placing a new trade and to avoid a duplicate", () => {
  expect(connectionWarning()).toMatch(/wait.*new trade/i);
  expect(connectionWarning()).toMatch(/do not try again.*(unsure|not sure)/i);
});

it("distinguishes a ready connection from an attempt in progress", () => {
  expect(apiConnectionLabel("connected")).toBe("Connected");
  expect(apiConnectionLabel("connecting")).toBe("Connecting");
});
