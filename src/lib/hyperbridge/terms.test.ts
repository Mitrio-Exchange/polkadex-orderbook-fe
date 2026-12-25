import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContractFunctionExecutionError, ContractFunctionRevertedError } from "viem";
import { BRIDGE_CHAINS, BRIDGE_TOKENS, type EvmChainConfig } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { readBridgeTerms } from "./terms";

/*
  The rules a send must follow, as our own contract on Ethereum and the runtime on this chain hold
  them (#418): a fee in the coin itself, a smallest amount, what can still arrive today, and the one
  contract this chain takes the coin from.
*/
const USDT = BRIDGE_TOKENS.usdt;
const OURS = USDT.chains.sepolia.hftAddress!;
const chain = vi.hoisted(() => ({
  contract: "" as string | null, precision: 6 as number | null, places: 6, fee: "2000000" as string | null, collector: "someone" as string | null,
  asked: [] as unknown[], down: false, hangs: false, evmId: 11155111 as number | Error,
}));
const evm = vi.hoisted(() => ({ feeOf: [true, 1_000_000n, 1n] as unknown, minAmountOf: 10_000n as unknown, leftToday: 5_000_000n as unknown, asked: [] as unknown[] }));
const no = () => new ContractFunctionExecutionError(new ContractFunctionRevertedError({ abi: [], functionName: "x" }), { abi: [], functionName: "x" });
const codec = (value: unknown) => ({ toJSON: () => value });
vi.mock("viem", async (original) => ({
  ...await original<typeof import("viem")>(),
  createPublicClient: () => ({ getChainId: async () => { if (chain.evmId instanceof Error) throw chain.evmId; return chain.evmId; }, readContract: async (call: { functionName: "feeOf" | "minAmountOf" | "leftToday"; address: string; args?: unknown[] }) => {
    evm.asked.push([call.functionName, call.address, ...(call.args ?? [])]);
    const value = evm[call.functionName];
    if (value instanceof Error) throw value;
    return value;
  } }),
}));
vi.mock("./substrateApiSingleton", () => ({ getSubstrateApi: () => {
  if (chain.hangs) return new Promise(() => {});
  if (chain.down) return Promise.reject(new Error("down"));
  const ask = (name: string, value: () => unknown) => async (...args: unknown[]) => { chain.asked.push([name, ...args]); return codec(value()); };
  return Promise.resolve({ query: {
    hyperFungibleToken: { tokenContracts: ask("tokenContracts", () => chain.contract), precisions: ask("precisions", () => chain.precision) },
    ismpParams: { bridgeFees: ask("bridgeFees", () => chain.fee), feeCollector: ask("feeCollector", () => chain.collector) },
    assets: { metadata: ask("metadata", () => ({ decimals: chain.places })) },
  } });
} }));
const reason = (work: Promise<unknown>) => work.then(() => "ready", (cause) => (cause instanceof BridgeStopped ? cause.reason : cause));

beforeEach(() => {
  Object.assign(chain, { contract: OURS.toLowerCase(), precision: 6, places: 6, fee: "2000000", collector: "someone", asked: [], down: false, hangs: false, evmId: 11155111 });
  Object.assign(evm, { feeOf: [true, 1_000_000n, 1n], minAmountOf: 10_000n, leftToday: 5_000_000n, asked: [] });
});

describe("towards this chain", () => {
  it("reads the fee and the smallest amount from our contract, for this chain", async () => {
    expect(await readBridgeTerms(USDT, true)).toEqual({ fee: 1_000_000n, least: 10_000n, most: null });
    const here = "0x5355425354524154452d50444558";
    expect(evm.asked).toEqual(expect.arrayContaining([["feeOf", OURS, here], ["minAmountOf", OURS, here]]));
  });
  it.each([0n, 1n])("is closed while the contract has no fee set, because it then takes nothing (unit %s)", async (unit) => {
    evm.feeOf = [false, 0n, unit];
    expect(await reason(readBridgeTerms(USDT, true))).toBe("closed");
  });
  it("is open with a fee of zero", async () => {
    evm.feeOf = [true, 0n, 1n];
    expect(await readBridgeTerms(USDT, true)).toMatchObject({ fee: 0n });
  });
  it.each(["feeOf", "minAmountOf"] as const)("is closed for a contract that does not know %s", async (name) => {
    evm[name] = no();
    expect(await reason(readBridgeTerms(USDT, true))).toBe("closed");
  });
  it("is closed when the contract takes only rounded amounts, which this screen does not check", async () => {
    evm.feeOf = [true, 0n, 1_000n];
    expect(await reason(readBridgeTerms(USDT, true))).toBe("closed");
  });
  it.each(["feeOf", "minAmountOf"] as const)("is unread when %s gets no answer", async (name) => {
    evm[name] = new Error("rpc down");
    expect(await reason(readBridgeTerms(USDT, true))).toBe("unread");
  });
});

describe("away from this chain", () => {
  it("reads the fee from the runtime and what can still be paid out today from the contract", async () => {
    expect(await readBridgeTerms(USDT, false)).toEqual({ fee: 2_000_000n, least: 1n, most: 5_000_000n });
    const there = { Evm: (BRIDGE_CHAINS.sepolia as EvmChainConfig).chainId };
    expect(chain.asked).toEqual(expect.arrayContaining([["bridgeFees", "777001", there], ["tokenContracts", there, "777001"], ["precisions", "777001", there]]));
    expect(evm.asked).toEqual([["leftToday", OURS]]);
  });
  it.each([[12, 5_000_000_000_000n], [4, 50_000n]])("gives the most in this chain's own scale of %s places", async (places, most) => {
    chain.places = places;
    expect(await readBridgeTerms(USDT, false)).toMatchObject({ most });
  });
  it("has no daily limit where the contract has none", async () => {
    evm.leftToday = no();
    expect(await readBridgeTerms(USDT, false)).toMatchObject({ most: null });
  });
  it("is unread when the daily limit gets no answer", async () => {
    evm.leftToday = new Error("rpc down");
    expect(await reason(readBridgeTerms(USDT, false))).toBe("unread");
  });
  it.each([["fee", "fee"], ["account for the fee", "collector"]] as const)("is closed while the runtime has no %s", async (_name, key) => {
    chain[key] = null;
    expect(await reason(readBridgeTerms(USDT, false))).toBe("closed");
  });
  it("is unread when this chain's scale is not usable", async () => {
    chain.places = 0;
    expect(await reason(readBridgeTerms(USDT, false))).toBe("unread");
  });
});

describe.each([["towards", true], ["away from", false]])("%s this chain", (_name, inbound) => {
  it.each([["none", null], ["another one", "0x080e4d3a1AFEC4025De70D0b432359Ee1781E794"]])("is closed when this chain takes the coin from %s", async (_which, contract) => {
    chain.contract = contract;
    expect(await reason(readBridgeTerms(USDT, inbound))).toBe("closed");
  });
  it("is closed when this chain reads the coin at another scale", async () => {
    chain.precision = 18;
    expect(await reason(readBridgeTerms(USDT, inbound))).toBe("closed");
  });
  it("is closed when the endpoint on the other side is another network", async () => {
    chain.evmId = 1;
    expect(await reason(readBridgeTerms(USDT, inbound))).toBe("closed");
  });
  it("is unread when the endpoint does not say which network it is", async () => {
    chain.evmId = new Error("rpc down");
    expect(await reason(readBridgeTerms(USDT, inbound))).toBe("unread");
  });
  it("is unread when this chain cannot be reached", async () => {
    chain.down = true;
    expect(await reason(readBridgeTerms(USDT, inbound))).toBe("unread");
  });
  it("stops waiting for a chain that never answers", async () => {
    vi.useFakeTimers();
    chain.hangs = true;
    const work = reason(readBridgeTerms(USDT, inbound));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await work).toBe("unread");
    vi.useRealTimers();
  });
  it.each([["contract", { sepolia: {}, polkadex: { assetId: "777001" } }], ["number", { sepolia: { hftAddress: OURS } }]])("is closed without a %s in the settings, and asks nobody", async (_what, chains) => {
    expect(await reason(readBridgeTerms({ ...USDT, chains }, inbound))).toBe("closed");
    expect([...chain.asked, ...evm.asked]).toEqual([]);
  });
});
