import { describe, expect, it } from "vitest";

import {
  REPLAY_POLICY,
  SDK_DEFAULTS_AT_10_69,
  recordsReadableContent,
  replayExpectation,
} from "./sentryReplayPolicy";

describe("replay policy", () => {
  it("does not record readable content", () => {
    /*
      Three screens put a trading-key password on screen - the unlock modal, the
      backup export and the backup import - and replay captures exactly the
      sessions where something went wrong.
    */
    expect(recordsReadableContent(REPLAY_POLICY)).toBe(false);
    expect(REPLAY_POLICY.maskAllInputs).toBe(true);
    expect(REPLAY_POLICY.maskAllText).toBe(true);
  });

  it("treats either mask being off as recording content", () => {
    // Both halves matter. Masking text while leaving inputs readable would
    // still capture the password field, and it is the more likely mistake
    // because "text" sounds like it covers everything.
    expect(recordsReadableContent({ ...REPLAY_POLICY, maskAllText: false })).toBe(true);
    expect(recordsReadableContent({ ...REPLAY_POLICY, maskAllInputs: false })).toBe(true);
  });

  it("still agrees with the SDK defaults, and will say so when it stops", () => {
    /*
      Not redundant. A default flipping from mask to unmask is exactly the kind
      of change that ships in a patch release, and the policy would then be
      doing real work rather than restating the library. Either way we want to
      find out here rather than from a replay.
    */
    expect(REPLAY_POLICY).toEqual(SDK_DEFAULTS_AT_10_69);
  });

  it("describes what a replay actually contains, so nobody expects more", () => {
    // The old comment promised the market, the amounts and the addresses.
    // Someone would have opened a replay mid-incident and found a grey
    // rectangle.
    const text = replayExpectation(REPLAY_POLICY);
    expect(text).toContain("interaction shape only");
    expect(text).toContain("not what was typed");
  });

  it("changes its description if the policy ever changes", () => {
    // The description is derived, not written twice - which is how the original
    // comment came to contradict the code.
    expect(replayExpectation({ ...REPLAY_POLICY, maskAllText: false })).toContain(
      "readable page content"
    );
  });
});
