import { BRAND } from "@/config/brand";

/**
 * Whether the exchange is deliberately closed, and what to say about it.
 *
 * WHY THIS EXISTS AS A MODULE RATHER THAN A TERNARY. Two env keys already
 * existed in the allowlist and NOTHING READ THEM. Config that nothing reads
 * changes nothing - the same failure the `CHAIN` block had, where it existed,
 * was tested, and had no callers. Setting MAINTENACE_MODE=true on the server
 * would have had no effect at all, which is the worst possible outcome for a
 * switch whose whole job is to be reached for in a hurry.
 *
 * THE SPELLING IS A TRAP AND IT IS LOAD-BEARING.
 *
 * The key is `MAINTENACE_MODE`. That is a typo - "maintenace" - inherited from
 * OFE and kept so the same env file feeds both apps. The predictable failure is
 * that someone deploying under pressure types the word CORRECTLY, sees nothing
 * happen, and concludes the feature is broken. So both spellings are accepted,
 * and the correct one is not a fallback but an equal: this is the one setting
 * where a silent miss costs the most.
 *
 * Import-free apart from the brand config.
 */

export type MaintenanceState =
  | { down: false }
  | { down: true; message: string };

/**
 * Whether a config value means "on".
 *
 * Deliberately generous on the way in. An operator reaching for this key is
 * mid-incident, and `MAINTENACE_MODE=TRUE`, `=1` or `=yes` all obviously mean
 * on - refusing them because the parser wanted lowercase "true" would be a
 * guard rail pointing the wrong way.
 *
 * Anything else is off, including an empty string and an absent key, because
 * the failure direction matters: an unreadable value must never take a working
 * exchange down.
 */
export const isOn = (value: string | null | undefined): boolean =>
  ["true", "1", "yes", "on"].includes((value ?? "").trim().toLowerCase());

/**
 * The default notice.
 *
 * Says three things a stranded user needs: that this is deliberate, that
 * nothing of theirs is at risk, and that there is nothing for them to fix. The
 * last is the one usually left out, and it is why people retry for ten minutes.
 */
export const DEFAULT_MAINTENANCE_MESSAGE =
  `${BRAND.name} is down for scheduled maintenance and will be back shortly. ` +
  `Your funds and your orders are unaffected - there is nothing you need to do.`;

/**
 * Read the two keys and decide.
 *
 * Takes the config map rather than reading it, so a test can pass a state
 * without a build. The caller passes the same runtime config the data layer
 * uses.
 */
export const maintenanceState = (
  config: Record<string, string | undefined> | null | undefined
): MaintenanceState => {
  const cfg = config ?? {};
  // Both spellings, equally. See the note above.
  const on = isOn(cfg.MAINTENACE_MODE) || isOn(cfg.MAINTENANCE_MODE);
  if (!on) return { down: false };

  const stated = (cfg.UNDER_MAINTENACE ?? cfg.UNDER_MAINTENANCE ?? "").trim();
  return { down: true, message: stated || DEFAULT_MAINTENANCE_MESSAGE };
};

/**
 * Routes that keep working while the exchange is closed.
 *
 * INERT TODAY, AND DELIBERATELY WRITTEN ANYWAY. None of these routes exists
 * yet - legal pages are the unbuilt half of E12-S14 - so this list currently
 * matches nothing.
 *
 * It is here because of the order things will happen in. A maintenance page
 * that swallows every route also swallows the terms and the privacy policy,
 * which are exactly the documents someone may want at the moment they cannot
 * reach their account. That question is easy to answer now, while maintenance
 * mode is being written, and easy to MISS later, when the legal pages are added
 * by someone not thinking about maintenance at all.
 *
 * Short and explicit rather than a pattern, so adding a route is a decision
 * somebody makes. The test for membership: it touches neither funds nor the
 * engine.
 */
export const ALWAYS_REACHABLE: readonly string[] = ["/legal", "/terms", "/privacy"] as const;

export const reachableDuringMaintenance = (pathname: string): boolean =>
  ALWAYS_REACHABLE.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
