/**
 * The first-run walk-through: which step a person is on, and whether to show it.
 *
 * WHY THE DECISION LIVES HERE
 * A tour that decides its own state inside a component ends up deciding it in
 * several components slightly differently, and the one that gets it wrong shows
 * a "connect your wallet" card to someone who is already trading. This module
 * is the only thing that answers the question, it is import-free, and it is
 * tested.
 *
 * WHAT THE DESIGN PROTOTYPES TAUGHT (docs/UX-PATTERNS.md)
 *
 * None of the nine prototypes has a walk-through at all. What two of them have
 * is a help strip on the home screen gated on NOTHING - it would greet a user on
 * their four-hundredth visit, with no way to dismiss it. Permanent help is not
 * help; it is furniture people stop seeing. So:
 *
 *   - dismissible, and the dismissal sticks
 *   - resumable: leaving after Connect returns you to step 2, not step 1
 *   - derived from CHAIN STATE, not from clicks. A step is done when the world
 *     says so. Clicking "next" past a step you have not actually completed
 *     teaches the tour a lie, and the prototypes' habit of drawing only happy
 *     paths is exactly how that ships.
 *   - usable while unfunded, because "Explore trading" is a legitimate first
 *     choice and a tour that needs money to make sense is one nobody finishes.
 */
import { TERMS } from "@/copy/terms";

/** The three phases the product is actually built around. */
export type TourStep = "connect" | "fund" | "trade";

export const TOUR_STEPS: TourStep[] = ["connect", "fund", "trade"];

/**
 * What the world says, not what the user clicked.
 *
 * `hasTraded` is deliberately separate from `hasBalance`: someone can fund and
 * then leave, and they should come back to "place your first trade" rather than
 * to a finished tour.
 */
export type TourFacts = {
  isConnected: boolean;
  hasTradingAccount: boolean;
  hasBalance: boolean;
  hasTraded: boolean;
};

/** What the user has told us, persisted. */
export type TourPreferences = {
  dismissed: boolean;
  /** Steps the user explicitly marked done. Advisory - facts still win. */
  acknowledged: TourStep[];
};

export const NO_PREFERENCES: TourPreferences = {
  dismissed: false,
  acknowledged: [],
};

/**
 * Is a step complete, per the chain rather than per the tour?
 *
 * Connect requires BOTH a wallet and a trading account. The account-flow
 * prototype batches proxy registration into the connect signature, so a session
 * with a wallet but no proxy is a half-finished connect - and telling that user
 * "you're connected, now add money" strands them at a step that cannot work.
 */
export const isStepComplete = (step: TourStep, facts: TourFacts): boolean => {
  switch (step) {
    case "connect":
      return facts.isConnected && facts.hasTradingAccount;
    case "fund":
      return facts.hasBalance;
    case "trade":
      return facts.hasTraded;
  }
};

/**
 * The step to show, or null when there is nothing left to teach.
 *
 * Returns the FIRST incomplete step, so the tour never runs ahead of reality.
 * A funded user who has not connected - which happens when a session expires
 * with a balance still on chain - is sent back to connect, not forward.
 */
export const currentStep = (facts: TourFacts): TourStep | null =>
  TOUR_STEPS.find((step) => !isStepComplete(step, facts)) ?? null;

export type TourVisibility =
  | { visible: false; reason: "dismissed" | "complete" }
  | { visible: true; step: TourStep; index: number; total: number };

/**
 * The single question a component should ask.
 *
 * Dismissal is checked BEFORE completeness, because a dismissed tour must stay
 * dismissed even if the user later un-completes a step - a balance can go to
 * zero after a withdrawal, and re-teaching someone who has already traded reads
 * as the app forgetting who they are.
 */
export const tourVisibility = (
  facts: TourFacts,
  prefs: TourPreferences = NO_PREFERENCES
): TourVisibility => {
  if (prefs.dismissed) return { visible: false, reason: "dismissed" };

  const step = currentStep(facts);
  if (!step) return { visible: false, reason: "complete" };

  return {
    visible: true,
    step,
    index: TOUR_STEPS.indexOf(step) + 1,
    total: TOUR_STEPS.length,
  };
};

/**
 * Copy, kept beside the logic so the two cannot drift.
 *
 * Written from the account-flow prototype's vocabulary, with two deliberate
 * departures:
 *
 * 1. No "no extra tap" claim on funding. The prototype marks the whole deposit
 *    phase "Automatic · no extra tap", but bridging from an EVM chain needs a
 *    signature in the SOURCE wallet and no prototype reconciles that. Promising
 *    it before anyone has watched the real flow is how a UI starts lying.
 * 2. "Look around first" is offered at every step, from Polkadex's "Explore
 *    trading" - the best idea in the bundle. Its sibling prototype called the
 *    same button "Later", which does the same thing while sounding like failure.
 */
export type TourCopy = {
  title: string;
  body: string;
  action: string;
  /** The non-committal exit. Never "Later". */
  secondary: string;
};

/**
 * What the wallet signs to set up a trading account. The settlement pallet
 * registers an account and adds its trading key in two calls: one transaction
 * where the runtime batches calls (utility.batchAll), two the first time where
 * it does not.
 */
export const setupSignatures = (batched: boolean): string =>
  batched
    ? "once, in one transaction that registers you and adds the account"
    : "twice the first time, once to register you and once to add the account";

const connectBody = (batched: boolean): string =>
  `Your wallet signs to set up your trading account: ${setupSignatures(batched)}. After that, orders don't ask your wallet for a signature at all.`;

export const TOUR_COPY: Record<TourStep, TourCopy> = {
  connect: {
    title: "Connect a wallet to begin",
    // Without a batch call, as on the venue's testnet; `tourCopy` gives the runtime's own.
    body: connectBody(false),
    action: TERMS.connectWallet,
    secondary: "Look around first",
  },
  fund: {
    title: `${TERMS.addFunds} to trade with`,
    body: "Bring funds from any supported chain. They arrive as one spendable balance - there is no second account to move them into.",
    action: TERMS.addFunds,
    secondary: "Look around first",
  },
  trade: {
    title: "Place your first order",
    body: "Pick a market, enter an amount, confirm. Your trading account signs it, so there is no wallet pop-up.",
    action: "Go to markets",
    secondary: "Look around first",
  },
};

/** A step's copy for this runtime: the connect step says how many signatures it takes. */
export const tourCopy = (step: TourStep, batched: boolean): TourCopy =>
  step === "connect" ? { ...TOUR_COPY.connect, body: connectBody(batched) } : TOUR_COPY[step];

/**
 * Progress for a "step 2 of 3" indicator.
 *
 * Counts COMPLETED steps, which is not the same as the current step's index: a
 * user who has connected and funded but not traded is on step 3 with 2 done.
 * Showing "3 of 3" to someone who has not traded overstates their progress.
 */
export const tourProgress = (
  facts: TourFacts
): { completed: number; total: number } => ({
  completed: TOUR_STEPS.filter((s) => isStepComplete(s, facts)).length,
  total: TOUR_STEPS.length,
});
