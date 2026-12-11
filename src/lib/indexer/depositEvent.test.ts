import { encodeAddress } from "@polkadot/util-crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readIndexedDepositNonce } from "./depositEvent";
import { readDeposit } from "./rows";
import deposits from "./fixtures/myDeposits.json";

const connection = vi.hoisted(() => vi.fn());
vi.mock("@orderbook/core/utils/orderbookService/venue/chain", async importOriginal => ({
  ...await importOriginal<typeof import("@orderbook/core/utils/orderbookService/venue/chain")>(), chainConnection: connection,
}));
const record = readDeposit(deposits.data.venueDeposits.nodes[0], "row");
const hash = "0x" + "ab".repeat(32), head = "0x" + "cd".repeat(32);
const config = { rpcUrl: "wss://venue.invalid", genesisHash: "0x" + "11".repeat(32), venueId: 0, pallet: "VenueSettlement" };
const hex = (value: string) => ({ toHex: () => value });
const nonce = "9007199254740993";
function provider() {
  const event = { section: "venueSettlement", method: "Deposited", data: [
    record.account, { type: "Local", value: "1" }, record.amount, nonce,
  ] };
  const events = [{}, {}, {}, { phase: { isApplyExtrinsic: true, asApplyExtrinsic: 0 }, event }];
  const at = { consts: { venueSettlement: { venueId: 0 } }, query: {
    timestamp: { now: async () => record.timeMs }, system: { events: async () => events },
  } };
  const block = { header: { number: "4790", hash: hex(hash) }, extrinsics: [{ hash: hex(record.extrinsicHash!) }] };
  const chain = { getFinalizedHead: async () => hex(head), getHeader: async () => ({ hash: hex(head), number: "5000" }),
    getBlockHash: vi.fn(async () => hex(hash)), getBlock: async () => ({ block }) };
  const api = { isReady: Promise.resolve(), genesisHash: hex(config.genesisHash), consts: at.consts, rpc: { chain }, at: vi.fn(async () => at) };
  connection.mockReturnValue(api);
  return { event, at, block, chain, api };
}

describe("the finalized event for a possibly overlapping deposit", () => {
  beforeEach(() => connection.mockReset());
  it("reads the exact event and preserves its full ingress sequence", async () => {
    const { api, chain } = provider();
    expect(await readIndexedDepositNonce(config, record)).toBe(nonce);
    expect(chain.getBlockHash).toHaveBeenCalledWith("4790");
    expect(api.at).toHaveBeenCalledWith(hash);
  });
  it("supports deposits without their own transaction ID", async () => {
    provider();
    expect(await readIndexedDepositNonce(config, { ...record, extrinsicHash: null })).toBe(nonce);
  });
  it.each(["genesis","unfinalized","anchor","finalized hash","height","block","venue","event index","method","account","asset","amount","nonce","time","transaction"])
    ("refuses a mismatched %s", async damage => {
      const { api, at, chain, block, event } = provider();
      let target = record;
      if (damage === "genesis") api.genesisHash = hex(head);
      if (damage === "unfinalized") chain.getHeader = async () => ({ hash: hex(head), number: "4789" });
      if (damage === "anchor") chain.getHeader = async () => ({ hash: hex(hash), number: "5000" });
      if (damage === "finalized hash") chain.getHeader = async () => ({ hash: hex(head), number: record.blockNumber });
      if (damage === "height") block.header.number = "4791";
      if (damage === "block") block.header.hash = hex(head);
      if (damage === "venue") api.at = vi.fn(async () => ({ ...at, consts: { venueSettlement: { venueId: 3 } } }));
      if (damage === "event index") target = { ...record, id: "4790-2" };
      if (damage === "method") event.method = "Withdrawn";
      if (damage === "account") event.data[0] = config.genesisHash;
      if (damage === "asset") event.data[1] = { type: "Native", value: "" };
      if (damage === "amount") event.data[2] = "500000001";
      if (damage === "nonce") event.data[3] = "18446744073709551616";
      if (damage === "time") at.query.timestamp.now = async () => record.timeMs + 1;
      if (damage === "transaction") block.extrinsics[0].hash = hex(head);
      await expect(readIndexedDepositNonce(config, target)).rejects.toThrow();
    });
});

it("withholds the overlap nonce if the finalized event points outside the block's transactions", async () => {
  const { block } = provider();
  block.extrinsics.length = 0;
  await expect(readIndexedDepositNonce(config, { ...record, extrinsicHash: null })).rejects.toThrow();
});
describe("opening public transfer records", () => {
  it.each(["time", "account", "asset", "units", "nonce", "missing transaction", "phase", "unknown phase", "height"])("withholds malformed %s evidence", async problem => {
    const { readTransferRecord } = await import("./transferRecord");
    const { at, block, event, chain } = provider();
    if (problem === "time") at.query.timestamp.now = async () => NaN;
    if (problem === "account") event.data[0] = "bad";
    if (problem === "asset") event.data[1] = { type: "Foreign", value: "7" };
    if (problem === "units") event.data[2] = (1n << 128n).toString();
    if (problem === "nonce") event.data[3] = "0";
    if (problem === "missing transaction") block.extrinsics.length = 0;
    if (problem === "unknown phase") {
      const events = await at.query.system.events();
      events[3].phase!.isApplyExtrinsic = false;
    }
    if (problem === "phase") {
      const events = await at.query.system.events();
      events[3].phase!.asApplyExtrinsic = -1;
    }
    if (problem === "height") chain.getHeader = async () => ({ hash: hex(head), number: "-1" });
    await expect(readTransferRecord(config, { kind: "deposit", height: "4790", id: "4790-3" })).rejects.toThrow();
  });
});


it("compares the chain's decoded account bytes across address display prefixes", async () => {
  const { event } = provider();
  event.data[0] = encodeAddress(record.account, 2);
  expect(await readIndexedDepositNonce(config, record)).toBe(nonce);
});

it("keeps a deposit's finalized event separate from a collection destination", async () => {
  const { readTransferRecord } = await import("./transferRecord");
  provider();
  const entry = await readTransferRecord(config, { kind: "deposit", height: "4790", id: "4790-3" });
  expect(entry).toMatchObject({ account: record.account, units: record.amount, nonce, destination: null });
});
