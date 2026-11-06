// @vitest-environment node
import { expect, it } from "vitest";
import { encodeAddress, decodeAddress } from "@polkadot/util-crypto";
import { assertDepositFileContext, encodeDepositRecovery, parseDepositRecovery, DEPOSIT_FILE_MAX_BYTES } from "./depositRecoveryFile";
import type { SavedDeposit } from "./depositRecovery";

const main = `0x${"11".repeat(32)}`, hash = `0x${"aa".repeat(32)}`;
const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
const attempt: SavedDeposit = { version: 1, main, hash, beforeBlock: "1000", beforeHash: `0x${"bb".repeat(32)}`,
  assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ", createdAt: 1,
  outcome: { state: "finalized", hash, blockHash: hash, ingressNonce: "41" },
  history: { floorBlock: "1000", headBlock: "1100", headHash: hash, nextBlock: "1000", nextHash: hash } };
const file = () => JSON.parse(encodeDepositRecovery(attempt, config));
it("round trips only public identity, without results, cursors, signing bytes or endpoint URLs", () => {
  const text = encodeDepositRecovery({ ...attempt, signature: "secret", signedBytes: "secret" } as SavedDeposit,
    { ...config, rpcUrl: "https://secret.invalid" } as typeof config);
  expect(parseDepositRecovery(text)).toMatchObject({ format: "venue-deposit-recovery", version: 1, hash, units: "2500001" });
  for (const key of ["outcome", "history", "secret", "signature", "signedBytes", "rpcUrl"]) expect(text).not.toContain(key);
});
it("matches wallet bytes and runtime pallet names across origins", () => {
  const parsed = parseDepositRecovery(encodeDepositRecovery(attempt, config));
  expect(() => assertDepositFileContext(parsed, encodeAddress(decodeAddress(main), 88), { ...config, pallet: "venueSettlement" })).not.toThrow();
  for (const other of [{ ...config, venueId: 1 }, { ...config, genesisHash: hash }, { ...config, pallet: "OtherVenue" }]) {
    expect(() => assertDepositFileContext(parsed, main, other)).toThrow();
  }
  expect(() => assertDepositFileContext(parsed, hash, config)).toThrow();
});
it.each([
  ["format", "venue-removal-recovery"], ["version", 2], ["hash", "0x00"], ["beforeHash", "bad"],
  ["beforeBlock", "01"], ["beforeBlock", (1n << 64n).toString()], ["main", "not an address"],
  ["genesisHash", null], ["venueId", -1], ["venueId", 2 ** 32], ["pallet", "bad-name"],
  ["assetId", "local:-1"], ["units", "0"], ["units", (1n << 128n).toString()],
  ["decimals", 39], ["decimals", 1.2], ["ticker", ""], ["createdAt", -1],
  ["outcome", { state: "finalized" }], ["history", { nextBlock: "1000" }], ["signedBytes", "0x1234"],
])("rejects invalid or extra %s: %j", (key, value) => {
  expect(() => parseDepositRecovery(JSON.stringify({ ...file(), [key]: value }))).toThrow();
});
it("rejects missing fields, malformed JSON, arrays, null and oversized UTF-8 input", () => {
  const missing = file(); delete missing.beforeHash;
  for (const text of [JSON.stringify(missing), "{", "[]", "null", " ".repeat(DEPOSIT_FILE_MAX_BYTES + 1),
    JSON.stringify({ ...file(), ticker: "é".repeat(DEPOSIT_FILE_MAX_BYTES / 2) })]) {
    expect(() => parseDepositRecovery(text)).toThrow();
  }
});
