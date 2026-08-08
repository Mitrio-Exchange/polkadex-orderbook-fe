import { NO_PREFERENCES } from "./tour";
import {
  TOUR_STORAGE_KEY,
  clearPreferences,
  loadPreferences,
  parsePreferences,
  savePreferences,
  serialisePreferences,
} from "./tourStorage";

/*
 * Two failure modes, opposite and equally bad:
 *
 *   - the prototypes' help strip could not be dismissed at all
 *   - a dismissal that does not survive a reload, so the button is a lie
 *
 * Plus one that takes the app down rather than the hint: storage throwing.
 */

const fakeStore = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
    removeItem: (k: string) => {
      delete data[k];
    },
    _data: data,
  };
};

const throwingStore = () => ({
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
});

describe("parsePreferences", () => {
  it("treats absent storage as not dismissed", () => {
    expect(parsePreferences(null)).toEqual(NO_PREFERENCES);
  });

  it("survives corrupt JSON without throwing", () => {
    // Costs the user a hint they can dismiss again. Throwing costs them the app.
    expect(parsePreferences("{not json")).toEqual(NO_PREFERENCES);
    expect(parsePreferences("null")).toEqual(NO_PREFERENCES);
    expect(parsePreferences("[]")).toEqual({ dismissed: false, acknowledged: [] });
  });

  it("reads a real dismissal", () => {
    expect(parsePreferences('{"dismissed":true,"acknowledged":["connect"]}')).toEqual({
      dismissed: true,
      acknowledged: ["connect"],
    });
  });

  it("does NOT accept a truthy non-boolean as a dismissal", () => {
    // A stored "true" or 1 means something else wrote this key. Guessing its
    // intent is how a tour vanishes for someone who never dismissed it.
    expect(parsePreferences('{"dismissed":"true"}').dismissed).toBe(false);
    expect(parsePreferences('{"dismissed":1}').dismissed).toBe(false);
    expect(parsePreferences('{"dismissed":"yes"}').dismissed).toBe(false);
  });

  it("drops step names it does not recognise", () => {
    // They arrive when the step list changes. Keeping them would let a retired
    // step count as acknowledged forever.
    expect(
      parsePreferences('{"dismissed":false,"acknowledged":["connect","kyc",7]}')
        .acknowledged
    ).toEqual(["connect"]);
  });

  it("tolerates acknowledged being the wrong type entirely", () => {
    expect(parsePreferences('{"acknowledged":"connect"}').acknowledged).toEqual([]);
  });
});

describe("round trip", () => {
  it("a dismissal survives serialise then parse - the button must not be a lie", () => {
    const prefs = { dismissed: true, acknowledged: ["connect", "fund"] as const };
    expect(parsePreferences(serialisePreferences({ ...prefs, acknowledged: [...prefs.acknowledged] }))).toEqual({
      dismissed: true,
      acknowledged: ["connect", "fund"],
    });
  });

  it("survives a save then load against a real-shaped store", () => {
    const s = fakeStore();
    expect(savePreferences({ dismissed: true, acknowledged: [] }, s)).toBe(true);
    expect(loadPreferences(s).dismissed).toBe(true);
  });

  it("writes under a versioned key", () => {
    // When the steps change, a v1 dismissal must not silently hide a v2 tour
    // from the people who were already here.
    const s = fakeStore();
    savePreferences({ dismissed: true, acknowledged: [] }, s);
    expect(Object.keys(s._data)).toEqual([TOUR_STORAGE_KEY]);
    expect(TOUR_STORAGE_KEY).toContain("v1");
  });
});

describe("storage that throws", () => {
  it("loads as not dismissed rather than crashing", () => {
    // Safari in private mode. An onboarding hint is not worth a white screen.
    expect(loadPreferences(throwingStore())).toEqual(NO_PREFERENCES);
  });

  it("REPORTS a failed write instead of pretending", () => {
    // A dismiss button that appears to work and does not is worse than one that
    // visibly cannot.
    expect(savePreferences({ dismissed: true, acknowledged: [] }, throwingStore())).toBe(
      false
    );
  });

  it("does not throw on clear", () => {
    expect(() => clearPreferences(throwingStore())).not.toThrow();
  });

  it("treats a missing store as absent, not as an error", () => {
    expect(loadPreferences(null)).toEqual(NO_PREFERENCES);
    expect(savePreferences({ dismissed: true, acknowledged: [] }, null)).toBe(false);
    expect(() => clearPreferences(null)).not.toThrow();
  });
});

describe("clear", () => {
  it("removes the key so the tour returns", () => {
    const s = fakeStore({ [TOUR_STORAGE_KEY]: '{"dismissed":true}' });
    clearPreferences(s);
    expect(loadPreferences(s)).toEqual(NO_PREFERENCES);
  });
});
