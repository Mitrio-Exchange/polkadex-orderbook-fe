/**
 * Which connect call-to-action the page body shows. At most one.
 *
 * WHY THIS EXISTS
 * Markets shipped with THREE prompts to connect a wallet on one screen: the
 * header button, the walk-through's step 1, and a standalone banner. All three
 * were individually defensible and together they read as nagging - and a screen
 * that asks three times for the same thing is a screen that trusts none of its
 * own components.
 *
 * That was my doing. I added the banner because dismissing the tour removed the
 * only prominent way in, which was true, and then did not check what happened
 * when the tour was still there.
 *
 * The rule:
 *
 *   - The HEADER button always stays. It is navigation furniture, small and
 *     expected in the same place on every screen, and it is not counted here.
 *   - The BODY gets one prompt or none. The tour already contains a connect
 *     button, so the banner is its understudy: it appears only when the tour
 *     does not.
 *
 * Import-free so the rule is testable without rendering anything.
 */

export type BodyConnectCta = "tour" | "prompt" | "none";

export const bodyConnectCta = ({
  isConnected,
  tourVisible,
}: {
  isConnected: boolean;
  tourVisible: boolean;
}): BodyConnectCta => {
  // Nothing to ask for. Checked first: a connected user should never see a
  // connect prompt even if the tour is mid-flow on a later step.
  if (isConnected) return "none";

  // The tour's step 1 already carries a connect button AND explains why. A
  // banner underneath it would repeat the ask without adding the reason.
  if (tourVisible) return "tour";

  // The tour is dismissed or finished, and the user still has no wallet. This
  // is the case the banner exists for - the way in must not disappear just
  // because someone closed an explanation.
  return "prompt";
};
