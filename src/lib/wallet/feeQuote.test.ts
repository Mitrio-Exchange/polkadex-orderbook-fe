import { describe, it, expect } from "vitest";

import { quotedFee, feeStatus, transferFee, type FeeQuoteResult } from "./feeQuote";

/*
 * The invariant under test is one sentence: a fee is only a number when the
 * query actually said so. Every other state is null.
 *
 * These are written against the SHAPE useTransactionFee really returns, not a
 * tidied version of it - `fee: 0` alongside `success: false` is the exact
 * object the hook hands over while loading and after a failure, and reading
 * `.fee` from it is the bug this module exists to make impossible.
 */

const r = (o: Partial<FeeQuoteResult>): FeeQuoteResult => ({
  fee: 0,
  success: false,
  loading: false,
  ...o,
});

describe("quotedFee", () => {
  it("returns the fee only when the query succeeded", () => {
    expect(quotedFee(r({ fee: 0.0128, success: true }))).toBe(0.0128);
  });

  it("is null while loading, even though fee reads 0", () => {
    // The dangerous case. 0 here means "not asked yet", and 0 reserves nothing.
    expect(quotedFee(r({ fee: 0, loading: true }))).toBeNull();
  });

  it("is null while loading even if a stale number is present", () => {
    expect(quotedFee(r({ fee: 0.0128, success: true, loading: true }))).toBeNull();
  });

  it("is null when the query failed", () => {
    expect(quotedFee(r({ fee: 0, success: false }))).toBeNull();
  });

  it("is null when there is no result at all", () => {
    expect(quotedFee(null)).toBeNull();
    expect(quotedFee(undefined)).toBeNull();
  });

  it("accepts a genuine zero fee, because success is what makes it real", () => {
    // Not expected on this chain, but the distinction being tested is
    // success-vs-not, NOT zero-vs-nonzero. Conflating them is the original bug.
    expect(quotedFee(r({ fee: 0, success: true }))).toBe(0);
  });

  it("rejects NaN and Infinity rather than passing them into arithmetic", () => {
    expect(quotedFee(r({ fee: NaN, success: true }))).toBeNull();
    expect(quotedFee(r({ fee: Infinity, success: true }))).toBeNull();
  });

  it("rejects a negative fee, which would ADD to the maximum", () => {
    expect(quotedFee(r({ fee: -0.01, success: true }))).toBeNull();
  });

  it("rejects a non-number the chain or a mock might produce", () => {
    expect(quotedFee(r({ fee: "0.01" as unknown as number, success: true }))).toBeNull();
  });
});

describe("feeStatus - so the UI can explain itself", () => {
  it("separates pending from unavailable", () => {
    expect(feeStatus(r({ loading: true }))).toBe("pending");
    expect(feeStatus(r({ success: false }))).toBe("unavailable");
    expect(feeStatus(r({ fee: 0.0128, success: true }))).toBe("quoted");
  });

  it("calls a missing result unavailable, not pending", () => {
    // Pending implies an answer is coming. Nothing is in flight here.
    expect(feeStatus(null)).toBe("unavailable");
  });

  it("agrees with quotedFee in every state", () => {
    // The two must never disagree: a 'quoted' status with a null fee would let
    // a caller render a maximum it does not have.
    const cases: FeeQuoteResult[] = [
      r({ fee: 0.0128, success: true }),
      r({ loading: true }),
      r({ success: false }),
      r({ fee: NaN, success: true }),
      r({ fee: -1, success: true }),
    ];
    for (const c of cases) {
      expect(feeStatus(c) === "quoted").toBe(quotedFee(c) !== null);
    }
  });
});

describe("transferFee - the two directions are not symmetric", () => {
  const good = r({ fee: 0.0128, success: true });

  it("charges nothing on trading -> funding, which submits no extrinsic", () => {
    // useWithdraw signs a payload and posts it to the engine over GraphQL.
    // There is no api.tx and no signAndSend in that path. The old form reserved
    // 0.02 anyway, which quietly reduced how much a user could take out.
    expect(transferFee("to-funding", good)).toBe(0);
  });

  it("charges nothing on trading -> funding even with NO quote", () => {
    // Not "unknown" - known to be zero. A null here would disable Max on a
    // direction whose cost we are certain about.
    expect(transferFee("to-funding", null)).toBe(0);
    expect(transferFee("to-funding", r({ loading: true }))).toBe(0);
  });

  it("uses the real quote on funding -> trading, which IS an extrinsic", () => {
    expect(transferFee("to-trading", good)).toBe(0.0128);
  });

  it("is null on funding -> trading when the quote is not in yet", () => {
    // The direction that matters: no number is better than a wrong one, because
    // a wrong one becomes a Max the chain rejects.
    expect(transferFee("to-trading", r({ loading: true }))).toBeNull();
    expect(transferFee("to-trading", null)).toBeNull();
    expect(transferFee("to-trading", r({ success: false }))).toBeNull();
  });

  it("never returns the old 0.02 constant from anywhere", () => {
    // The constant is gone. If it reappears as a fallback, this fails.
    const states = [good, r({ loading: true }), r({ success: false }), null];
    for (const s of states) {
      expect(transferFee("to-trading", s)).not.toBe(0.02);
      expect(transferFee("to-funding", s)).not.toBe(0.02);
    }
  });
});
