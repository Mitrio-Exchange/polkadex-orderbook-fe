/**
 * What Session Replay is allowed to record, as a decision rather than an
 * inheritance.
 *
 * WHY THIS FILE EXISTS (E14-S1)
 * `sentry.ts` carried this comment beside `replayIntegration`:
 *
 *     "Replays are kept only for sessions that errored... Left unmasked
 *      deliberately, and worth revisiting before public launch."
 *
 * The call passed only `blockAllMedia: true`. Verified in the installed SDK
 * (`@sentry/replay`, constructor of `class Replay`):
 *
 *     maskAllText = true,
 *     maskAllInputs = true,
 *     blockAllMedia = true,
 *
 * So all three were already the defaults, the one flag we passed was a no-op,
 * and replays have been heavily masked the whole time. The comment described
 * the opposite of what shipped.
 *
 * That is the less alarming of the two possible readings - nothing was being
 * over-collected - but it is not harmless. It promised diagnostic value that
 * did not exist. Someone would have opened a replay mid-incident expecting to
 * see the market and the amounts, and found a grey rectangle.
 *
 * THE DECISION
 * Masking stays ON, and is now stated. Three screens put a password field on
 * screen - the unlock modal, the backup export, the backup import - and replay
 * captures exactly the sessions where something went wrong. Unmasking text on a
 * self-custodial exchange would also record wallet addresses, balances and
 * order sizes, which is a privacy-policy question before it is an engineering
 * one.
 *
 * The cost is accepted knowingly: replays show interaction shape, not content.
 * They answer "what did they click" and not "what did they type". Anyone
 * debugging from one should expect that, which is the point of writing it down.
 *
 * Import-free so the policy is testable without loading the SDK.
 */

export type ReplayPolicy = {
  maskAllText: boolean;
  maskAllInputs: boolean;
  blockAllMedia: boolean;
};

export const REPLAY_POLICY: ReplayPolicy = {
  // Wallet addresses, balances and order sizes are all text on these screens.
  maskAllText: true,
  // Passwords for the trading key are typed in three places.
  maskAllInputs: true,
  // Nothing we render as media is diagnostic, and images are the largest thing
  // a replay can carry.
  blockAllMedia: true,
};

/**
 * The SDK's own defaults at the version installed when this was written.
 *
 * Recorded so the test can show whether the policy still agrees with them. If a
 * future version flips one, the policy keeps MM where it is - but we want to
 * KNOW, because a default flipping from mask to unmask is the kind of change
 * that ships silently in a patch release.
 */
export const SDK_DEFAULTS_AT_10_69: ReplayPolicy = {
  maskAllText: true,
  maskAllInputs: true,
  blockAllMedia: true,
};

/**
 * Would this configuration record readable text?
 *
 * Phrased as the question a reviewer actually has, rather than as three
 * booleans they have to combine correctly in their head.
 */
export const recordsReadableContent = (p: ReplayPolicy): boolean =>
  !p.maskAllText || !p.maskAllInputs;

/**
 * What a person reading a replay should expect to see.
 *
 * Exported so it can go in the docs and stay true, rather than being written
 * once in a comment that drifts - which is precisely what happened before.
 */
export const replayExpectation = (p: ReplayPolicy): string =>
  recordsReadableContent(p)
    ? "Replays record readable page content, including anything on screen at the time."
    : "Replays record interaction shape only. Text and inputs are masked, so a replay shows what was clicked, not what was typed or displayed.";
