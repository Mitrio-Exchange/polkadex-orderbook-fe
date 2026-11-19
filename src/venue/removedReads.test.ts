import { describe, expect, it } from "vitest";

/*
 * Pallet spec §18.14 ruling 84: there is no fee account. FeeAccount and TreasuryShareBps are no
 * longer storage, set_fee_account and set_treasury_share (calls 9 and 10) are gone with their events
 * and the error NotFeeAccountOrGovernance, and a fee split names NetworkTreasury and Verifiers only.
 * A read of any of them fails against the chain at d36488f, and only at run time, so the source is
 * scanned for them, comments and tests aside. Vite's glob reads the files the bundler reads.
 */
const SOURCES = import.meta.glob("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const REMOVED =
  /\b(?:fee_?account|treasury_?share(?:_?bps)?|set_?fee_?account|set_?treasury_?share|FeeAccountChanged|TreasuryShareChanged|NotFeeAccountOrGovernance|EngineLicensor|VenueOperator)\b/i;

const comment = (line: string) => /^(\/\/|\/\*|\*)/.test(line.trim());

const reads = (): string[] =>
  Object.entries(SOURCES).flatMap(([file, text]) =>
    /\.test\.tsx?$/.test(file)
      ? []
      : text
          .split("\n")
          .filter((line) => !comment(line) && REMOVED.test(line))
          .map((line) => `${file}: ${line.trim()}`)
  );

describe("no read of what ruling 84 removed", () => {
  it("scans the app's source, so it cannot pass over nothing", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    expect(Object.keys(SOURCES)).toContain("/src/venue/chain.ts");
  });

  it("finds a planted read of each removed item, and not a longer word (engineering rule 12)", () => {
    const planted = [
      "api.query.venueSettlement.feeAccount()",
      "at.query.venueSettlement.treasuryShareBps()",
      "api.tx.venueSettlement.setFeeAccount(account)",
      "api.tx.venueSettlement.setTreasuryShare(500)",
      'event.method === "FeeAccountChanged"',
      '{ role: "VenueOperator", share: 100 }',
    ];
    for (const line of planted) expect(line).toMatch(REMOVED);
    expect("const feeAccounting = 1").not.toMatch(REMOVED);
  });

  it("finds none in the source", () => {
    expect(reads()).toEqual([]);
  });
});
