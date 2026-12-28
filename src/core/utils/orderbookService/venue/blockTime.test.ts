// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { blockTimeReader } from "./blockTime";

const number = (n: number) => ({ toString: () => String(n) });
/** A chain with a steady clock of `step` ms, and the constants a runtime may publish. */
const chain = (consts: object, step = 12_000, head = 1_000) => {
  const state = (block: number) => ({ consts, query: { timestamp: { now: async () => number(block * step) } } });
  return {
    consts,
    at: vi.fn(async (hash: number) => state(hash)),
    rpc: { chain: {
      getFinalizedHead: vi.fn(async () => head),
      getHeader: vi.fn(async () => ({ number: number(head) })),
      getBlockHash: vi.fn(async (block: number) => block),
    } },
  };
};
const read = (api: unknown) => blockTimeReader(async () => api as never)();

describe("how long a block takes", () => {
  it("uses the time the network publishes, without measuring", async () => {
    const babe = chain({ babe: { expectedBlockTime: number(6_000) } });
    expect(await read(babe)).toBe(6_000);
    expect(babe.rpc.chain.getBlockHash).not.toHaveBeenCalled();
    expect(await read(chain({ timestamp: { minimumPeriod: number(3_000) } }))).toBe(6_000);
  });
  it("measures the chain's own clock when nothing is published", async () => {
    expect(await read(chain({ timestamp: { minimumPeriod: number(0) } }))).toBe(12_000);
    expect(await read(chain({}, 12_000, 90))).toBeNull();
  });
  it("asks the network once, and again after a failure or an unknown answer", async () => {
    const api = chain({ babe: { expectedBlockTime: number(6_000) } });
    const connect = vi.fn(async () => api as never).mockRejectedValueOnce(Error("offline"));
    const time = blockTimeReader(connect);
    expect(await time()).toBeNull();
    expect(await time()).toBe(6_000); expect(await time()).toBe(6_000);
    expect(connect).toHaveBeenCalledTimes(2);
  });
});
