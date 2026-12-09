import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { verifiedChain } from "./verifiedChain.ts";

const testHash = "0x" + "ab".repeat(32);
const mainnet = "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c";
const venue = { pallet: "VenueSettlement", venueId: 0 };
const api = hash => ({ consts: { venueSettlement: { venueId: 0 } }, genesisHash: { toHex: () => hash }, disconnect: async () => {} });
test("returns only the selected test chain", async () => {
  const chain = api(testHash);
  assert.equal(await verifiedChain(chain, testHash, venue), chain);
});
for (const [name, actual, expected] of [
  ["wrong chain", testHash, "0x" + "cd".repeat(32)], ["mainnet", mainnet, mainnet], ["invalid identity", "", ""],
]) test("disconnects and refuses " + name, async () => {
  let closed = false;
  await assert.rejects(verifiedChain({ ...api(actual), disconnect: async () => { closed = true; } }, expected, venue), /testnet genesis/i);
  assert.equal(closed, true);
});
test("all harness connections pass the genesis guard", () => {
  assert.match(readFileSync(new URL("../lib/chain.ts", import.meta.url), "utf8"), /verifiedChain\(api, ENV.genesis, \{ pallet: ENV.pallet, venueId: ENV.venueId \}, process.env.E2E_RUNTIME_SPEC\)/);
});
test("scheduled qualification runs the complete browser suite with explicit deployment configuration", () => {
  const flow = readFileSync(new URL("../../.github/workflows/testnet-journey.yml", import.meta.url), "utf8");
  for (const word of ["cron:", "workflow_dispatch:", "environment: qualification-testnet", "cancel-in-progress: false", "npm ci", "npx playwright test --max-failures=1", "E2E_BASE_URL", "E2E_RPC_URL", "E2E_GENESIS_HASH", "E2E_GATEWAY_UPSTREAM", "E2E_ID", "E2E_PALLET"]) assert.ok(flow.includes(word), word);
  assert.doesNotMatch(flow, /pull_request:|continue-on-error: true|upload-artifact/);
});
test("rejects a release runtime mismatch", async () => {
  const chain = { ...api(testHash), runtimeVersion: { specVersion: { toString: () => "12" } } };
  await assert.rejects(verifiedChain(chain, testHash, venue, "13"), /runtime/i);
  assert.equal(await verifiedChain(chain, testHash, venue, "12"), chain);
});
test("release evidence waits for an operator-confirmed deployment and records its CID and indexer", () => {
  const flow = readFileSync(new URL("../../.github/workflows/testnet-journey.yml", import.meta.url), "utf8");
  assert.match(flow, /if: github\.ref_name == github\.event\.repository\.default_branch && vars\.Q1_RELEASE_CONFIRMED == 'true'/);
  for (const field of ["APP_CID", "INDEXER_URL"]) {
    assert.ok(flow.split("for key in ")[1].split("; do")[0].includes(field));
    assert.ok(flow.split("Record test configuration")[1].includes("$" + field));
  }
});

for (const [name, consts] of [
  ["pallet absent", {}],
  ["venue ID absent", { venueSettlement: {} }],
  ["venue ID differs", { venueSettlement: { venueId: 1 } }],
]) test("refuses the configured chain before funding when " + name, async () => {
  let closed = false;
  const chain = { ...api(testHash), consts, runtimeVersion: { specVersion: 394 }, disconnect: async () => { closed = true; } };
  await assert.rejects(verifiedChain(chain, testHash, venue, "394"), /venue pallet or venue ID/i);
  assert.equal(closed, true);
});
