import { describe, expect, it } from "vitest";

import { CURRENT_WITHIN_BLOCKS, coverageOf, type CoverageInput } from "./coverage";
import health from "./fixtures/health.json";
import { readHealth } from "./rows";

const GENESIS = health.data._metadata.genesisHash;
const HEALTH = readHealth(health.data._metadata, "m");
const AT = 1_795_000_000_000;

const ok = (over: Partial<typeof HEALTH> = {}) => ({ ok: true as const, value: { ...HEALTH, ...over } });
const down = { ok: false as const, error: { kind: "network" as const, detail: "offline" } };
const fresh = { refreshedAt: AT, complete: true, error: null };

const input = (over: Partial<CoverageInput>): CoverageInput => ({
  setting: "ready",
  expectedGenesis: GENESIS,
  health: ok(),
  list: fresh,
  ...over,
});

describe("coverage", () => {
  it("the fixture is current (two blocks behind), so the base case is up to date", () => {
    expect(BigInt(HEALTH.targetHeight) - BigInt(HEALTH.lastProcessedHeight)).toBe(2n);
    expect(coverageOf(input({}))).toEqual({ kind: "upToDate", asOf: AT });
  });

  it("no indexer configured is its own state, whatever else is known", () => {
    expect(coverageOf(input({ setting: "none", health: down, list: null }))).toEqual({ kind: "noIndexer" });
    expect(coverageOf(input({ setting: "invalid" }))).toEqual({ kind: "misconfigured" });
  });

  it("catching up: N blocks behind", () => {
    const behind = CURRENT_WITHIN_BLOCKS + 95;
    const got = coverageOf(input({ health: ok({ lastProcessedHeight: "4000", targetHeight: String(4000 + behind) }) }));
    expect(got).toEqual({ kind: "catchingUp", blocksBehind: behind, morePages: false, asOf: AT });
    // Exactly at the tolerance is current.
    expect(coverageOf(input({ health: ok({ lastProcessedHeight: "4000", targetHeight: String(4000 + CURRENT_WITHIN_BLOCKS) }) })).kind).toBe("upToDate");
    expect(coverageOf(input({ currentWithin: 0, health: ok({ lastProcessedHeight: "4000", targetHeight: "4001" }) })).kind).toBe("catchingUp");
  });

  it("catching up: this browser has pages still to read", () => {
    // The fixture's real gap (2 blocks) is reported, not rounded to 0.
    expect(coverageOf(input({ list: { ...fresh, complete: false } }))).toEqual({ kind: "catchingUp", blocksBehind: 2, morePages: true, asOf: AT });
  });

  it("an indexer ahead of its target is not negative blocks behind", () => {
    expect(coverageOf(input({ health: ok({ lastProcessedHeight: "5000", targetHeight: "4990" }) }))).toEqual({ kind: "upToDate", asOf: AT });
  });

  it("unreachable, showing cached rows from their time", () => {
    expect(coverageOf(input({ health: down }))).toEqual({ kind: "unreachable", cachedAsOf: AT, reason: "network" });
    const listFailed = { refreshedAt: AT, complete: false, error: { kind: "malformed" as const, detail: "x" } };
    expect(coverageOf(input({ list: listFailed }))).toEqual({ kind: "unreachable", cachedAsOf: AT, reason: "malformed" });
  });

  it("unreachable and nothing cached", () => {
    expect(coverageOf(input({ health: down, list: { refreshedAt: null, complete: false, error: down.error } }))).toEqual({ kind: "unreachableEmpty", reason: "network" });
    expect(coverageOf(input({ health: down, list: null }))).toEqual({ kind: "unreachableEmpty", reason: "network" });
  });

  it("another chain's indexer is never shown as this chain's history", () => {
    const other = "0x" + "ab".repeat(32);
    expect(coverageOf(input({ health: ok({ genesisHash: other }) }))).toEqual({ kind: "wrongChain" });
    // The twin: the same hash in another case is the same chain.
    expect(coverageOf(input({ health: ok({ genesisHash: GENESIS.toUpperCase().replace("0X", "0x") }) })).kind).toBe("upToDate");
    // An indexer that does not say which chain cannot be checked: its rows are not this chain's.
    expect(coverageOf(input({ health: ok({ genesisHash: null }) }))).toEqual({ kind: "chainUnverified" });
  });

  it("before anything is asked, cached rows are cached, not current", () => {
    expect(coverageOf(input({ health: null, list: { refreshedAt: AT, complete: true, error: null } }))).toEqual({ kind: "checking", cachedAsOf: AT });
    expect(coverageOf(input({ health: ok(), list: null }))).toEqual({ kind: "checking", cachedAsOf: null });
    // A stopped read is not an answer either way.
    const aborted = { ok: false as const, error: { kind: "aborted" as const, detail: "stopped" } };
    expect(coverageOf(input({ health: aborted })).kind).toBe("checking");
  });
});
