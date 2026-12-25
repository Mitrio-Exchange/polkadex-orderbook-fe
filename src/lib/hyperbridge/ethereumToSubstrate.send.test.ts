import { beforeEach, describe, expect, it, vi } from "vitest";
import { BRIDGE_TOKENS, type EvmChainConfig } from "@/config/bridge";
import { ContractFunctionExecutionError, ContractFunctionRevertedError, InsufficientFundsError } from "viem";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { parseRpcUrls } from "./rpcTransport";
import { transferTokens } from "./ethereumToSubstrate";

/*
  The shipping send against a source network that behaves like Ethereum: an allowance that only an
  approval changes, a coin that refuses to go from one allowance straight to another (USDT there), and
  receipts that can say the network turned a request down.
*/
const net = vi.hoisted(() => ({
  log: [] as string[], allowance: 0n, weth: false, fee: 7n as bigint | null, grant: undefined as bigint | undefined,
  reads: [] as string[], strict: true, lag: 0, approval: "success", send: "success", events: ["PostRequestEvent"] as string[], down: "" as string, trial: "yes", tried: [] as string[], later: "", waited: 0,
  // What our contract asks (#418), one answer for each read. The last one stays.
  bridgeFees: [0n] as bigint[], least: 0n, contract: undefined as string | undefined, sent: [] as object[],
}));
// This chain has each coin's own contract registered, unless a test names another.
vi.mock("./substrateApiSingleton", () => ({ getSubstrateApi: async () => ({ query: { hyperFungibleToken: {
  tokenContracts: async (_chain: object, id: string) => ({ toJSON: () => net.contract ??
    Object.values(BRIDGE_TOKENS).find((token) => token.chains.polkadex?.assetId === id)?.chains.sepolia.hftAddress?.toLowerCase() }),
  precisions: async (id: string) => ({ toJSON: () => Object.values(BRIDGE_TOKENS).find((token) => token.chains.polkadex?.assetId === id)?.decimals }),
} } }) }));
vi.mock("@hyperbridge/sdk", () => ({ WrappedHyperFungibleTokenABI: [] }));
vi.mock("viem", async (original) => ({
  ...await original<typeof import("viem")>(),
  createPublicClient: ({ chain }: { chain: { id: number } }) => ({
    getChainId: async () => chain.id,
    readContract: async ({ functionName }: { functionName: string }) => {
      net.reads.push(functionName);
      if (net.down === functionName) throw new Error("rpc down");
      if (functionName === "isWeth") return net.weth;
      if (functionName === "feeOf") return [true, net.bridgeFees.length > 1 ? net.bridgeFees.shift() : net.bridgeFees[0], 1n];
      if (functionName === "minAmountOf") return net.least;
      if (functionName === "quote") { if (net.fee === null) throw no("quote"); return net.fee; }
      if (net.lag > 0) { net.lag -= 1; return 0n; }
      return net.allowance;
    },
    simulateContract: async ({ functionName, args: [params], value, account }: { functionName: string; args: [{ amount: bigint }]; value: bigint; account: string }) => {
      net.tried.push(`${functionName} ${params.amount} with ${value} from ${account.slice(0, 4)}`);
      if (net.trial === "no") throw no("send");
      if (net.trial === "poor") throw new ContractFunctionExecutionError(new InsufficientFundsError(), { abi: [], functionName: "send" });
      if (net.trial === "down") throw new Error("rpc down");
    },
    // As in viem: a wait gives back the receipt it first saw, however many blocks it waits for.
    waitForTransactionReceipt: async ({ hash, confirmations = 1 }: { hash: string; confirmations?: number }) => {
      if (net.down === "receipt") throw new Error("rpc down");
      if (hash === "send") net.waited = confirmations;
      return { status: hash === "send" ? net.send : net.approval, logs: [] };
    },
    getTransactionReceipt: async () => {
      if (net.later === "gone") throw new Error("no such receipt");
      return { status: net.waited >= 3 && net.later ? net.later : net.send, logs: [] };
    },
  }),
  getContract: () => ({ write: { send: async ([params]: [{ amount: bigint }], { value }: { value: bigint }) => {
    net.log.push(`send ${params.amount} with ${value}`);
    net.sent.push(params);
    if (net.down === "send") throw new Error("lost");
    return "send";
  } } }),
  parseEventLogs: () => net.events.map((eventName) => ({ eventName, args: {} })),
}));
const no = (functionName: string) => new ContractFunctionExecutionError(new ContractFunctionRevertedError({ abi: [], functionName }), { abi: [], functionName });
const walletClient = { writeContract: async ({ functionName, args }: { functionName: string; args: [string, bigint] }) => {
  net.log.push(`${functionName} ${args[1]}`);
  if (net.down === "wallet") throw Object.assign(new Error("no"), { code: 4001 });
  if (net.strict && args[1] > 0n && net.allowance > 0n) throw new Error("approve from one amount to another");
  if (net.approval === "success") net.allowance = net.grant ?? args[1];
  return "approve";
} };
const send = (amount = "2.5", token = BRIDGE_TOKENS.usdt, shownFee = 0n) => {
  const result = transferTokens({ amount, token, shownFee, walletClient: walletClient as never, address: "0x1111111111111111111111111111111111111111",
    recipient: `0x${"22".repeat(32)}` });
  const settled = result.then(() => null, (cause: unknown) => cause);
  return vi.runAllTimersAsync().then(() => settled);
};
const stopped = (cause: unknown) => (cause instanceof BridgeStopped ? cause.reason : cause);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(net, { log: [], reads: [], allowance: 0n, weth: false, fee: 7n, grant: undefined, strict: true, lag: 0,
    approval: "success", send: "success", events: ["PostRequestEvent"], down: "", trial: "yes", tried: [], later: "", waited: 0,
    bridgeFees: [0n], least: 0n, contract: undefined, sent: [] });
  return () => vi.useRealTimers();
});

describe("what the bridge may take", () => {
  it("is this amount and no more", async () => {
    expect(await send()).toBeNull();
    expect(net.log).toEqual(["approve 2500000", "send 2500000 with 7"]);
  });
  it("is cleared first when a smaller approval is left, which USDT on Ethereum asks for", async () => {
    net.allowance = 1_000_000n;
    expect(await send()).toBeNull();
    expect(net.log).toEqual(["approve 0", "approve 2500000", "send 2500000 with 7"]);
  });
  it.each([2_500_000n, 9_000_000n])("is not asked for again when %s is approved already", async (held) => {
    net.allowance = held;
    expect(await send()).toBeNull();
    expect(net.log).toEqual(["send 2500000 with 7"]);
  });
  it("is not asked for when the coin is the network's own", async () => {
    net.weth = true;
    expect(await send("1", BRIDGE_TOKENS.weth)).toBeNull();
    expect(net.log).toEqual(["send 1000000000000000000 with 1000000000000000007"]);
  });
});

describe("the bridge's own fee (#418)", () => {
  it("is approved with the amount, and the amount itself is what goes", async () => {
    net.bridgeFees = [1_000_000n];
    expect(await send("100", BRIDGE_TOKENS.usdt, 1_000_000n)).toBeNull();
    expect(net.log).toEqual(["approve 101000000", "send 100000000 with 7"]);
  });
  it("is asked for again when an approval covers the amount only", async () => {
    net.bridgeFees = [1_000_000n];
    net.allowance = 100_000_000n;
    expect(await send("100", BRIDGE_TOKENS.usdt, 1_000_000n)).toBeNull();
    expect(net.log).toEqual(["approve 0", "approve 101000000", "send 100000000 with 7"]);
  });
  it.each([0n, 999_999n, 1_000_001n])("stops the send when %s was shown and it is 1000000 now", async (shown) => {
    net.bridgeFees = [1_000_000n];
    expect(stopped(await send("100", BRIDGE_TOKENS.usdt, shown))).toBe("changed");
    expect(net.log).toEqual([]);
  });
  it("stops the send when it changes while the approval waits", async () => {
    net.bridgeFees = [1_000_000n, 2_000_000n];
    expect(stopped(await send("100", BRIDGE_TOKENS.usdt, 1_000_000n))).toBe("changed");
    expect(net.log).toEqual(["approve 101000000"]);
  });
});

describe("our contract's other rules (#418)", () => {
  it("get a request that never expires", async () => {
    await send();
    expect(net.sent).toEqual([expect.objectContaining({ timeout: 0n, amount: 2_500_000n })]);
  });
  it("stop an amount below the smallest one before the wallet is asked", async () => {
    net.least = 2_500_001n;
    expect(stopped(await send())).toBe("changed");
    expect(net.log).toEqual([]);
    net.least = 2_500_000n;
    expect(await send()).toBeNull();
  });
  it("get no approval for a contract that this chain does not know, so no coins go where they cannot arrive", async () => {
    net.contract = "0x080e4d3a1afec4025de70d0b432359ee1781e794";
    expect(stopped(await send())).toBe("closed");
    expect(net.log).toEqual([]);
  });
});

describe("the fee and the trial", () => {
  it("tries the exact request it then sends, from the same wallet", async () => {
    expect(await send()).toBeNull();
    expect(net.tried).toEqual(["send 2500000 with 7 from 0x11"]);
  });
  it("sends without a fee where the contract gives none and takes the request, as on the test network", async () => {
    net.fee = null;
    expect(await send()).toBeNull();
    expect(net.log).toEqual(["approve 2500000", "send 2500000 with 0"]);
  });
  it("reads the fee after the approval, so it is not an old one", async () => {
    await send();
    expect(net.reads.at(-1)).toBe("quote");
  });
});

describe("nothing is sent", () => {
  const nothing = () => expect(net.log.filter((line) => line.startsWith("send"))).toEqual([]);
  it("when the result of the approval cannot be read", async () => {
    net.down = "receipt";
    expect(stopped(await send())).toBe("waiting");
    nothing();
  });
  it("when the network turns the approval down", async () => {
    net.approval = "reverted";
    expect(stopped(await send())).toBe("approval");
    nothing();
  });
  it("when clearing the old approval is turned down", async () => {
    net.allowance = 1n;
    net.approval = "reverted";
    expect(stopped(await send())).toBe("approval");
    expect(net.log).toEqual(["approve 0"]);
  });
  it("when the person lowers the amount in the wallet", async () => {
    net.grant = 2_499_999n;
    expect(stopped(await send())).toBe("approval");
    nothing();
  });
  it("but a node that is a moment behind is asked again", async () => {
    // The first read is the one before the approval.
    net.lag = 3;
    expect(await send()).toBeNull();
    expect(net.log).toEqual(["approve 2500000", "send 2500000 with 7"]);
  });
  it.each([["the network would turn the request down", "no"], ["the wallet holds too little", "poor"]])("when %s", async (_name, trial) => {
    net.trial = trial;
    expect(stopped(await send())).toBe("trial");
    nothing();
  });
  it("when the trial gets no answer", async () => {
    net.trial = "down";
    expect(stopped(await send())).toBe("unread");
    nothing();
  });
  it.each(["isWeth", "allowance", "quote"])("when the network cannot be reached for %s", async (name) => {
    net.down = name;
    expect(stopped(await send())).toBe("unread");
    nothing();
  });
  it("when the person says no, which stays the wallet's own answer", async () => {
    net.down = "wallet";
    const cause = await send();
    expect(stopped(cause)).toBe("wallet");
    expect(cause).toMatchObject({ cause: { code: 4001 } });
    nothing();
  });
});

describe("after it was sent", () => {
  it("says so when the network turned it down", async () => {
    net.send = "reverted";
    expect(stopped(await send())).toBe("refused");
  });
  it("does not say no when the request succeeds in a later block", async () => {
    Object.assign(net, { send: "reverted", later: "success" });
    expect(await send()).toBeNull();
  });
  it("stays unknown when that block and its receipt are gone", async () => {
    Object.assign(net, { send: "reverted", later: "gone" });
    const cause = await send();
    expect(cause).toBeInstanceOf(Error);
    expect(cause).not.toBeInstanceOf(BridgeStopped);
  });
  it.each([["the reply is lost", { down: "send" }], ["there is no request in the receipt", { events: [] }], ["it holds another event", { events: ["Other"] }]])(
    "does not say nothing was sent when %s", async (_name, change) => {
      Object.assign(net, change);
      const cause = await send();
      expect(cause).toBeInstanceOf(Error);
      expect(cause).not.toBeInstanceOf(BridgeStopped);
    });
});

it("reads the test network without a key in the address when nothing else is set", async () => {
  vi.stubEnv("VITE_BRIDGE_SEPOLIA_RPC_URL", undefined);
  vi.resetModules();
  const { BRIDGE_CHAINS } = await import("@/config/bridge");
  const urls = parseRpcUrls((BRIDGE_CHAINS.sepolia as EvmChainConfig).rpcUrl);
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) expect(new URL(url)).toMatchObject({ pathname: "/", search: "", username: "" });
  vi.unstubAllEnvs();
});
