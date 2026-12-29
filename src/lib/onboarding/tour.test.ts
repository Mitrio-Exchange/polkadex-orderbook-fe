import { TOUR } from "@/copy/tour";
import {
  NO_PREFERENCES,
  TOUR_COPY,
  TOUR_STEPS,
  type TourFacts,
  currentStep,
  isStepComplete,
  tourCopy,
  tourProgress,
  tourVisibility,
} from "./tour";

const facts = (over: Partial<TourFacts> = {}): TourFacts => ({
  isConnected: false,
  hasTradingAccount: false,
  hasBalance: false,
  hasTraded: false,
  ...over,
});

const CONNECTED = { isConnected: true, hasTradingAccount: true };

describe("step completion is decided by the chain, not by clicks", () => {
  it("does not count a wallet without a trading account as connected", () => {
    // The account-flow prototype batches proxy registration into the connect
    // signature. A session with a wallet but no proxy is a HALF-finished
    // connect, and telling that user "now add money" strands them at a step
    // that cannot work.
    expect(
      isStepComplete("connect", facts({ isConnected: true }))
    ).toBe(false);
    expect(isStepComplete("connect", facts(CONNECTED))).toBe(true);
  });

  it("separates having money from having traded", () => {
    const funded = facts({ ...CONNECTED, hasBalance: true });
    expect(isStepComplete("fund", funded)).toBe(true);
    // Someone can fund and then leave. They should return to "place your first
    // trade", not to a finished tour.
    expect(isStepComplete("trade", funded)).toBe(false);
  });
});

describe("currentStep", () => {
  it("starts at connect", () => {
    expect(currentStep(facts())).toBe("connect");
  });

  it("advances only as reality does", () => {
    expect(currentStep(facts(CONNECTED))).toBe("fund");
    expect(currentStep(facts({ ...CONNECTED, hasBalance: true }))).toBe("trade");
  });

  it("is null when there is nothing left to teach", () => {
    expect(
      currentStep(facts({ ...CONNECTED, hasBalance: true, hasTraded: true }))
    ).toBeNull();
  });

  it("NEVER RUNS AHEAD OF REALITY - a funded but disconnected user goes back", () => {
    // Happens when a session expires with a balance still on chain. Sending
    // that person to "place your first order" offers an action that cannot
    // succeed, which is worse than sending them back a step.
    expect(currentStep(facts({ hasBalance: true, hasTraded: false }))).toBe(
      "connect"
    );
  });
});

describe("visibility", () => {
  it("shows the first incomplete step with its position", () => {
    const v = tourVisibility(facts(CONNECTED));
    expect(v).toEqual({ visible: true, step: "fund", index: 2, total: 3 });
  });

  it("STAYS DISMISSED even if a step later becomes incomplete", () => {
    // A balance can drop to zero after a withdrawal. Re-teaching someone who
    // has already traded reads as the app forgetting who they are - and the
    // prototypes' ungated help strip is the failure this guards against.
    const withdrawn = facts({ ...CONNECTED, hasTraded: true });
    expect(tourVisibility(withdrawn, { dismissed: true, acknowledged: [] })).toEqual({
      visible: false,
      reason: "dismissed",
    });
  });

  it("distinguishes dismissed from complete", () => {
    const done = facts({ ...CONNECTED, hasBalance: true, hasTraded: true });
    expect(tourVisibility(done)).toEqual({ visible: false, reason: "complete" });
  });

  it("is visible to a brand new user by default", () => {
    expect(tourVisibility(facts(), NO_PREFERENCES).visible).toBe(true);
  });

  it("does not require a balance to be useful", () => {
    // "Explore trading" is a legitimate first choice. A tour that only makes
    // sense once funded is one nobody finishes.
    const v = tourVisibility(facts(CONNECTED));
    expect(v.visible && v.step).toBe("fund");
  });
});

describe("progress counts what is DONE, not where you are", () => {
  it("reports 2 of 3 for a funded user who has not traded", () => {
    // They are ON step 3. Showing "3 of 3" overstates it.
    expect(tourProgress(facts({ ...CONNECTED, hasBalance: true }))).toEqual({
      completed: 2,
      total: 3,
    });
  });

  it("reports 0 and 3 at the extremes", () => {
    expect(tourProgress(facts()).completed).toBe(0);
    expect(
      tourProgress(facts({ ...CONNECTED, hasBalance: true, hasTraded: true }))
        .completed
    ).toBe(3);
  });
});

describe("copy", () => {
  it("passes the plain-language checks and says only true things (review C12)", async () => {
    const { copyProblems } = await import("@/copy/check");
    const { TOUR } = await import("@/copy/tour");
    const texts = [
      ...TOUR_STEPS.flatMap((step) => Object.values(TOUR_COPY[step])),
      tourCopy("connect", true).body,
      tourCopy("connect", null).body,
      tourCopy("connect", false).body,
    ];
    for (const text of texts) {
      expect(copyProblems(text)).toEqual([]);
      expect(text.toLowerCase()).not.toContain("trading account");
      // Funds still shows what is in your wallet apart from what is ready to trade.
      expect(text.toLowerCase()).not.toContain("no second account");
    }
    // The sentences come from the copy deck, not from this module.
    expect(TOUR_COPY.fund.body).toBe(TOUR.fundBody);
    expect(TOUR_COPY.trade.body).toBe(TOUR.tradeBody);
  });

  it("asks for a wallet check without guessing the setup path", () => {
    const guide = tourCopy("connect", null);
    expect(guide.body).not.toMatch(/once|twice/i);
    expect(guide.body).toMatch(/check.*wallet/i);
    expect(guide.title).toBe(TOUR.connectTitle);
    expect(guide.secondary).toBe(TOUR.lookAround);
    for (const step of ["fund", "trade"] as const) expect(tourCopy(step, null)).toEqual(TOUR_COPY[step]);
  });

  it("covers every step", () => {
    for (const step of TOUR_STEPS) {
      expect(TOUR_COPY[step].title).toBeTruthy();
      expect(TOUR_COPY[step].action).toBeTruthy();
    }
  });

  it("never labels the non-committal exit 'Later'", () => {
    // Polkadex's "Explore trading" and Mitra's "Later" do the same thing; one
    // sounds like an option and the other like a failure.
    for (const step of TOUR_STEPS) {
      expect(TOUR_COPY[step].secondary.toLowerCase()).not.toContain("later");
    }
  });

  it("does not repeat the unproven 'no extra tap' claim on funding", () => {
    // The prototype marks the deposit phase "Automatic - no extra tap", but
    // bridging from an EVM chain needs a signature in the SOURCE wallet and no
    // prototype reconciles that. Promising it is how a UI starts lying.
    const body = TOUR_COPY.fund.body.toLowerCase();
    expect(body).not.toContain("no extra tap");
    expect(body).not.toContain("automatic");
  });

  it("promises signature-free trading only where it is true", () => {
    // True after the proxy exists - so it belongs on the trade step, and must
    // not appear on connect, which is the one step that DOES ask for a
    // signature.
    expect(TOUR_COPY.trade.body).toContain("your wallet stays shut");
    // The settlement pallet registers an account and adds its trading key in two calls: one
    // transaction where the runtime batches calls, two the first time where it does not.
    expect(tourCopy("connect", false).body).toContain(TOUR.twice);
    expect(tourCopy("connect", false).body).not.toMatch(/one transaction/i);
    expect(tourCopy("connect", true).body).toContain(TOUR.once);
    expect(tourCopy("connect", true).body).not.toMatch(/twice/i);
    // The default is the runtime without a batch call, and the other steps do not depend on it.
    expect(TOUR_COPY.connect).toEqual(tourCopy("connect", false));
    for (const step of ["fund", "trade"] as const) expect(tourCopy(step, true)).toEqual(TOUR_COPY[step]);
  });
});
