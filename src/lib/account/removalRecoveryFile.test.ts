// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ss58 } from "@/venue/codec";
import { encodeRemovalRecovery, parseRemovalRecovery, assertRecoveryContext, RECOVERY_FILE_MAX_BYTES } from "./removalRecoveryFile";

const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
const attempt = { version: 1 as const, main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`,
  hash: `0x${"ab".repeat(32)}`, beforeBlock: "9007199254740993001", createdAt: 1, observedBlock: "9007199254740993100", state: "confirmed" as const };
const portable = () => JSON.parse(encodeRemovalRecovery(attempt, config));
describe("portable public removal recovery file", () => {
  it("exports only public identity fields and never transfers a status or cursor", () => {
    const encoded = encodeRemovalRecovery({ ...attempt, password: "secret", signature: "secret", history: { nextBlock: "1" } } as never, config);
    expect(JSON.parse(encoded)).toEqual({ ...config, format: "venue-removal-recovery", version: 1,
      main: ss58(attempt.main), proxy: ss58(attempt.proxy), hash: attempt.hash, beforeBlock: attempt.beforeBlock, createdAt: 1 });
    expect(encoded).not.toMatch(/password|signature|history|confirmed|observedBlock/);
  });
  it("matches the wallet by bytes across address formats", () => {
    const file = parseRemovalRecovery(JSON.stringify(portable()));
    expect(() => assertRecoveryContext(file, attempt.main, config)).not.toThrow();
    expect(file.beforeBlock).toBe("9007199254740993001");
  });
  it.each([
    { version: 2 }, { format: "key-backup" }, { hash: "0x00" }, { main: "bad address" }, { proxy: "" },
    { beforeBlock: "18446744073709551616" }, { beforeBlock: "1e3" }, { beforeBlock: 1 },
    { createdAt: -1 }, { venueId: 4294967296 }, { pallet: "" }, { state: "confirmed" },
    { history: {} }, { encoded: "private key" }, { signature: "private signature" },
  ])("rejects malformed or unexpected fields: %j", (patch) => {
    expect(() => parseRemovalRecovery(JSON.stringify({ ...portable(), ...patch }))).toThrow();
  });
  it.each(["", "not JSON", "null", "[]", "{}", " ".repeat(RECOVERY_FILE_MAX_BYTES + 1)])("rejects an invalid or oversized file", (text) => {
    expect(() => parseRemovalRecovery(text)).toThrow();
  });
  it.each(["wallet", "chain", "venue", "pallet"])("rejects another %s before import", (field) => {
    const file = parseRemovalRecovery(JSON.stringify(portable()));
    const changed = { ...config };
    if (field === "chain") changed.genesisHash = `0x${"44".repeat(32)}`;
    if (field === "venue") changed.venueId = 1;
    if (field === "pallet") changed.pallet = "VenueSettlement2";
    expect(() => assertRecoveryContext(file, field === "wallet" ? attempt.proxy : attempt.main, changed)).toThrow();
  });
});
