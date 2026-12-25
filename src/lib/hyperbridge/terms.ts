import { createPublicClient, toHex, type Address } from "viem";
import { activeNetwork } from "@/config/activeNetwork";
import { BRIDGE_CHAINS, EVM_CHAIN, EVM_NETWORK as EVM, type BridgeTokenConfig, type SubstrateChainConfig } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { rpcTransport, saidNo } from "./rpcTransport";
import { getSubstrateApi } from "./substrateApiSingleton";

const HERE = BRIDGE_CHAINS.polkadex as SubstrateChainConfig;
const ANSWER_MS = 15_000;

/**
 * What a send must follow now, in the smallest unit of the coin where it leaves.
 *
 * fee: paid on top of the amount, in the coin itself, to the bridge. Not the relayer fee.
 * least: a smaller amount is refused, because it could not arrive.
 * most: what can still be paid out on the other side today, or null where there is no limit.
 */
export type BridgeTerms = { fee: bigint; least: bigint; most: bigint | null };

const view = (name: string, inputs: string[], outputs: string[]) => ({
  type: "function" as const, name, stateMutability: "view" as const,
  inputs: inputs.map((type) => ({ name: "", type })), outputs: outputs.map((type) => ({ name: "", type })),
});
const RULES = [
  view("feeOf", ["bytes"], ["bool", "uint256", "uint256"]),
  view("minAmountOf", ["bytes"], ["uint256"]),
  view("leftToday", [], ["uint256"]),
];

const closed = (cause?: unknown): never => { throw new BridgeStopped("closed", cause); };

async function read(token: BridgeTokenConfig, inbound: boolean): Promise<BridgeTerms> {
  const contract = token.chains[EVM.id]?.hftAddress as Address | undefined;
  const assetId = token.chains[HERE.id]?.assetId;
  if (!contract || !assetId) return closed();

  const api = await getSubstrateApi(HERE.wsUrl);
  // On mainnet the bridge and the exchange are on one chain. The test networks can differ.
  if (activeNetwork.network === "mainnet" && api.genesisHash.toHex() !== activeNetwork.genesisHash) return closed();
  const ask = async (pallet: string, item: string, ...args: unknown[]) => (await api.query[pallet][item](...args)).toJSON();
  const there = { Evm: EVM.chainId };

  // This chain takes the coin from one contract only. Coins sent through another one never arrive.
  const [known, scale] = await Promise.all([
    ask("hyperFungibleToken", "tokenContracts", there, assetId), ask("hyperFungibleToken", "precisions", assetId, there),
  ]);
  if (typeof known !== "string" || known.toLowerCase() !== contract.toLowerCase() || scale !== token.decimals) return closed();

  const evm = createPublicClient({ chain: EVM_CHAIN, transport: rpcTransport(EVM.rpcUrl) });
  if (await evm.getChainId() !== EVM.chainId) return closed();
  const rule = (functionName: string, args: unknown[] = []) => evm.readContract({ address: contract, abi: RULES, functionName, args }) as Promise<unknown>;
  // A contract that does not know the question is not ours. No answer at all stays unread.
  const ours = (cause: unknown) => (saidNo(cause) ? closed(cause) : Promise.reject(cause));

  if (inbound) {
    const dest = toHex(HERE.stateMachineId);
    const [[set, fee, unit], least] = await Promise.all([
      rule("feeOf", [dest]).catch(ours) as Promise<[boolean, bigint, bigint]>, rule("minAmountOf", [dest]).catch(ours) as Promise<bigint>,
    ]);
    return set && unit === 1n ? { fee, least, most: null } : closed();
  }

  const [fee, collector, metadata, left] = await Promise.all([
    ask("ismpParams", "bridgeFees", assetId, there), ask("ismpParams", "feeCollector"), ask("assets", "metadata", assetId),
    (rule("leftToday") as Promise<bigint>).catch((cause) => { if (saidNo(cause)) return null; throw cause; }),
  ]);
  if (fee === null || !collector) return closed();
  const places = (metadata as { decimals?: unknown } | null)?.decimals;
  if (typeof places !== "number" || !Number.isInteger(places) || places <= 0 || places > 255) throw new Error("No usable scale for the coin");
  return {
    fee: BigInt(fee as string | number), least: 1n,
    most: left === null ? null : (left * 10n ** BigInt(places)) / 10n ** BigInt(token.decimals),
  };
}

/** Read the rules for one coin in one direction. A BridgeStopped error says "closed" or "unread". */
export async function readBridgeTerms(token: BridgeTokenConfig, inbound: boolean): Promise<BridgeTerms> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // The connection to this chain tries again for ever, so the wait needs its own end.
    return await Promise.race([read(token, inbound), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The network did not answer")), ANSWER_MS);
    })]);
  } catch (cause) {
    throw cause instanceof BridgeStopped ? cause : new BridgeStopped("unread", cause);
  } finally {
    clearTimeout(timer);
  }
}
