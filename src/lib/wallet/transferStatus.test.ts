import { describe, expect, it } from "vitest";

import { copyProblems } from "@/copy/check";
import { COLLECT } from "@/copy/collect";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import type { ClaimRecord } from "@/core/utils/orderbookService/venue/chain";
import { laneStatus } from "@/core/utils/orderbookService/venue/funds";

import { TRANSFER_STATUS_KINDS, transferStatusKind } from "./transferStatus";

/*
 * Story R1 (sprint 10): every status the venue service writes is said through a
 * plain kind, and History shows the copy deck's sentence for it. These are the
 * service's own strings (core/utils/orderbookService/venue/funds.ts), so a new
 * reason there still lands on the right kind by its leading word.
 */
const WITHDRAWALS: [string, keyof typeof TRANSFER_STATUS][] = [
  ["CLAIMED", "collected"],
  ["REVOKED: governance's recovery snapshot holds it", "revoked"],
  ["PENDING: the chain's record of its snapshot is not read yet", "requested"],
  ["DISPUTED: no lane pays while a signer's dispute stands", "held"],
  ["EXPIRED: claims closed", "expired"],
  ["RETURNED: credited back to your trading balance", "expired"],
  ["RETURNED: back", "expired"],
  ["READY: fast lane, paid at once", "ready"],
  ["DISPUTED: the fast lane has no room and the slow lane waits for the dispute", "held"],
  ["DISPUTED: the slow lane waits for a dispute on an earlier snapshot", "held"],
  ["READY: slow lane", "ready"],
  ["WAITING: for the slow lane", "notReady"],
  ["WAITING: slow lane opens at block 1300 (now 1100)", "notReady"],
  ["PENDING: waiting for the next snapshot", "requested"],
  ["INQUEUE", "requested"],
  ["CONFIRMED", "notReady"],
  ["FAILED", "failed"],
];
const DEPOSITS: [string, keyof typeof TRANSFER_STATUS][] = [
  ["EXPIRED: claims closed", "unknown"],
  ["RETURNED: credited back to your trading balance", "unknown"],
  ["CONFIRMED", "added"],
  ["PENDING: the venue has not applied it yet", "adding"],
  ["FAILED", "failed"],
];

describe("transferStatusKind", () => {
  it.each(WITHDRAWALS)("a withdrawal's %s is %s", (status, kind) => {
    expect(transferStatusKind(status, "withdrawal")).toBe(kind);
  });

  it.each(DEPOSITS)("a deposit's %s is %s", (status, kind) => {
    expect(transferStatusKind(status, "deposit")).toBe(kind);
  });

  it("reads the word before the reason, in any case, and nothing in the reason", () => {
    expect(transferStatusKind("  ready  ", "withdrawal")).toBe("ready");
    expect(transferStatusKind("disputed: x", "withdrawal")).toBe("held");
    expect(transferStatusKind("WAITING: not READY yet", "withdrawal")).toBe("notReady");
    expect(transferStatusKind("WAITING: not DISPUTED", "withdrawal")).toBe("notReady");
  });

  it("is unknown for anything it does not list, never a guess", () => {
    for (const status of [undefined, null, 7, {}, "", "   ", ": reason", "SOMETHING_NEW: a reason", "toString", "__proto__"]) {
      expect(transferStatusKind(status, "withdrawal")).toBe("unknown");
      expect(transferStatusKind(status, "deposit")).toBe("unknown");
    }
    // A word known in one direction is unknown in the other.
    expect(transferStatusKind("CLAIMED", "deposit")).toBe("unknown");
    expect(transferStatusKind("READY: slow lane", "deposit")).toBe("unknown");
    // Positive twin: the same words are known where they belong.
    expect(transferStatusKind("CLAIMED", "withdrawal")).toBe("collected");
  });

  it("lists every kind the reader can return", () => {
    const returned = new Set([...WITHDRAWALS, ...DEPOSITS].map(([, kind]) => kind).concat("unknown"));
    expect([...returned].sort()).toEqual([...TRANSFER_STATUS_KINDS].sort());
  });
});

/*
 * Review of sprint 10: driven from the service's own branches, so a reason or a
 * word laneStatus starts writing is checked here, not only the strings above.
 */
describe("every branch of the service's laneStatus has a known kind", () => {
  const r = (o: Partial<ClaimRecord> = {}): ClaimRecord => ({
    status: "accepted",
    publicDispute: false,
    slowLaneOpensAt: 1300n,
    claimsClosed: false,
    claimed: false,
    fastLaneRoom: 0n,
    now: 1100n,
    ...o,
  });
  const BRANCHES: [string, ClaimRecord, keyof typeof TRANSFER_STATUS][] = [
    ["claimed", r({ claimed: true }), "collected"],
    ["revoked", r({ status: "revoked" }), "revoked"],
    ["no record", r({ status: null }), "requested"],
    ["a signer's dispute", r({ status: "disputed" }), "held"],
    ["claims closed", r({ claimsClosed: true }), "expired"],
    ["fast lane", r({ fastLaneRoom: 10n }), "ready"],
    ["a public dispute, no room", r({ status: "disputed", publicDispute: true }), "held"],
    ["slow lane held (ruling 82)", r({ now: 1300n, disputePending: true }), "held"],
    ["slow lane", r({ now: 1300n }), "ready"],
    ["slow lane not open", r(), "notReady"],
    ["no slow lane yet", r({ slowLaneOpensAt: null }), "notReady"],
  ];

  it.each(BRANCHES)("%s", (_name, record, kind) => {
    const status = laneStatus(10n, record);
    expect(transferStatusKind(status, "withdrawal")).toBe(kind);
    expect(TRANSFER_STATUS[kind]).not.toContain(status);
  });
});

describe("the words History shows (src/copy/transferStatus.ts)", () => {
  it("has one sentence for every kind, each passing the copy checks", () => {
    expect(Object.keys(TRANSFER_STATUS).sort()).toEqual([...TRANSFER_STATUS_KINDS].sort());
    for (const kind of TRANSFER_STATUS_KINDS) expect(copyProblems(TRANSFER_STATUS[kind])).toEqual([]);
  });

  it("says a dispute hold in the collect panel's words, with no time, no outcome and no raw status", () => {
    const held = TRANSFER_STATUS[transferStatusKind("DISPUTED: the slow lane waits for a dispute on an earlier snapshot", "withdrawal")];
    expect(held).toBe(COLLECT.held);
    for (const sentence of held.split(/(?<=\.)\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(15);
    // Review of sprint 10: no promise of what follows the check.
    expect(held).not.toMatch(/until it ends|will be|not lost|wait until/i);
    expect(held).not.toMatch(/DISPUTED|snapshot|lane|block|\d/);
    // Positive twin: the probe does catch the raw status it rules out.
    expect("DISPUTED: the slow lane waits").toMatch(/DISPUTED|snapshot|lane|block|\d/);
  });

  it("says a revoked send is stopped for now, promising no outcome either way", () => {
    expect(TRANSFER_STATUS.revoked).toMatch(/for now/);
    expect(TRANSFER_STATUS.revoked).not.toMatch(/\b(?:lost|gone|never|safe|will be)\b/i);
    // Twin: the probe catches the promise it rules out.
    expect("Your coins are safe and will be back.").toMatch(/\b(?:lost|gone|never|safe|will be)\b/i);
  });

  it("never prints the service's own words for any status", () => {
    for (const [status, kind] of [...WITHDRAWALS, ...DEPOSITS]) {
      const said = TRANSFER_STATUS[kind];
      expect(said).not.toContain(status);
      expect(said).not.toMatch(/^[A-Z]{4,}/);
    }
  });
});
