import { describe, it, expect } from "vitest";

import { pairOrUndefined } from "./keyringPair";

const SOURCES = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
});

const PAIR = { address: "5Trade", isLocked: true } as never;

describe("pairOrUndefined", () => {
  it("returns the pair when the keyring has it", () => {
    expect(pairOrUndefined({ getPair: () => PAIR }, "5Trade")).toBe(PAIR);
  });

  it("returns undefined where the real keyring THROWS", () => {
    // @polkadot/ui-keyring: "Unable to retrieve keypair", and before load
    // "Keyring not initialised". Both are "no pair here" to every caller.
    for (const message of ["Unable to retrieve keypair '5Trade'", "Keyring not initialised"]) {
      const wallet = {
        getPair: () => {
          throw new Error(message);
        },
      };
      expect(pairOrUndefined(wallet, "5Trade")).toBeUndefined();
    }
  });

  it("returns undefined with no wallet or no address, without asking", () => {
    let asked = false;
    const wallet = {
      getPair: () => {
        asked = true;
        return PAIR;
      },
    };
    expect(pairOrUndefined(undefined, "5Trade")).toBeUndefined();
    expect(pairOrUndefined(wallet, "")).toBeUndefined();
    expect(pairOrUndefined(wallet, null)).toBeUndefined();
    expect(asked).toBe(false);
  });
});

describe("no raw getPair calls", () => {
  it("scans a real number of files", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
  });

  it("calls getPair only inside the wrapper", () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => path !== "/src/core/helpers/keyringPair.ts")
      .filter(([path]) => !/\.test\.tsx?$/.test(path))
      .filter(([, src]) => /\bgetPair\b/.test(src))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
