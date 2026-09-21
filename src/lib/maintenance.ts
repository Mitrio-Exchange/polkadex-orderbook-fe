import { BRAND } from "@/config/brand";
import { LEGAL_ROUTES } from "@/lib/routes/legal";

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
 * A maintenance page that swallows every route also swallows the terms and the
 * privacy policy, which are exactly the documents someone may want at the
 * moment they cannot reach their account.
 *
 * READ FROM THE SAME PLACE THE ROUTER READS. This list was written a commit
 * before the legal pages existed, so it named three paths that resolved to
 * nothing - a list referring to nothing, which rots as quietly as config
 * nothing reads. It now comes from `routes/legal.ts`, and a test asserts the
 * allowlist and the registered routes are the same set, so adding a legal page
 * without keeping it reachable during maintenance fails rather than surprises.
 *
 * The test for membership: it touches neither funds nor the engine.
 */
export const ALWAYS_REACHABLE: readonly string[] = LEGAL_ROUTES;

export const reachableDuringMaintenance = (pathname: string): boolean =>
  ALWAYS_REACHABLE.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
