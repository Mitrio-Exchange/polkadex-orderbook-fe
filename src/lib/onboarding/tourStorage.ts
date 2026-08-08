/**
 * Persisting what the user told the walk-through.
 *
 * Separate from `tour.ts` because the decision logic must stay import-free and
 * storage-free: a rule about which step to show should be testable without a
 * DOM. This module owns the storage half, and it owns the failure modes that
 * come with it.
 *
 * THE FAILURE MODE THAT MATTERS
 * The prototypes' help strip could not be dismissed at all. The opposite defect
 * is just as bad and much easier to ship: a dismissal that does not survive a
 * reload, so the tour returns every visit and the dismiss button becomes a lie.
 * Both are covered below.
 *
 * Storage is never allowed to throw. Safari in private mode throws on
 * `localStorage.setItem`, and an onboarding hint is not worth taking the app
 * down for. A failed write means the tour reappears next visit, which is a
 * nuisance; an uncaught exception here means a white screen.
 */

import type { TourPreferences, TourStep } from "./tour";
import { NO_PREFERENCES, TOUR_STEPS } from "./tour";

export const TOUR_STORAGE_KEY = "mm.onboarding.tour.v1";

/**
 * The version suffix is deliberate. When the steps change, the old shape stops
 * being meaningful - and silently reading a v1 dismissal to hide a v2 tour
 * would deny the new walk-through to exactly the people who most need it: the
 * ones who were already here.
 */

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

/**
 * Parse whatever is in storage into preferences.
 *
 * Exported and pure so the parsing rules can be tested without a browser. Every
 * malformed shape degrades to "not dismissed" rather than throwing: a corrupt
 * value should cost the user a hint they can dismiss again, not a crash.
 */
export const parsePreferences = (raw: string | null): TourPreferences => {
  if (!raw) return NO_PREFERENCES;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return NO_PREFERENCES;
  }

  if (typeof parsed !== "object" || parsed === null) return NO_PREFERENCES;

  const value = parsed as Record<string, unknown>;

  // `dismissed` is coerced strictly. A stored `"true"` string or a `1` is not a
  // dismissal - it is a sign something else wrote this key, and guessing its
  // intent is how a tour disappears for someone who never dismissed it.
  const dismissed = value.dismissed === true;

  // Unknown step names are dropped rather than kept. They arrive when the step
  // list changes, and keeping them would let a retired step count as
  // acknowledged forever.
  const acknowledged = Array.isArray(value.acknowledged)
    ? (value.acknowledged.filter(
        (s): s is TourStep =>
          typeof s === "string" && (TOUR_STEPS as string[]).includes(s)
      ) as TourStep[])
    : [];

  return { dismissed, acknowledged };
};

export const serialisePreferences = (prefs: TourPreferences): string =>
  JSON.stringify({
    dismissed: prefs.dismissed,
    acknowledged: prefs.acknowledged,
  });

const store = (): StorageLike | null => {
  try {
    // Access can throw, not just fail: a sandboxed iframe raises on the
    // property read itself, before any method is called.
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

export const loadPreferences = (storage: StorageLike | null = store()): TourPreferences => {
  if (!storage) return NO_PREFERENCES;
  try {
    return parsePreferences(storage.getItem(TOUR_STORAGE_KEY));
  } catch {
    return NO_PREFERENCES;
  }
};

/**
 * Returns whether the write succeeded, rather than throwing or pretending.
 *
 * The caller can decide what a failed write means. What it must not do is
 * report success it does not have - a dismiss button that appears to work and
 * does not is worse than one that visibly cannot.
 */
export const savePreferences = (
  prefs: TourPreferences,
  storage: StorageLike | null = store()
): boolean => {
  if (!storage) return false;
  try {
    storage.setItem(TOUR_STORAGE_KEY, serialisePreferences(prefs));
    return true;
  } catch {
    return false;
  }
};

export const clearPreferences = (storage: StorageLike | null = store()): void => {
  if (!storage) return;
  try {
    storage.removeItem(TOUR_STORAGE_KEY);
  } catch {
    // Nothing to do and nothing worth reporting.
  }
};
