import type { ApiPromise } from "@polkadot/api";
import type { ExitNetwork } from "@/config/exit";
import { depositHash } from "@/lib/wallet/depositHistory";
import { assetArg, exitChain, exitRecord, palletKey } from "@/venue/chain";
import { amount, decodeLedger, ss58 } from "@/venue/codec";
import { exitArguments, exitProofs, type ExitArguments } from "@/venue/exit";
import { exitGate } from "@/venue/exitGate";
import { blockWaitMs } from "@/lib/chain/blockWait";
import { blockTimeAt, type ClockAt } from "./blockTime";
import { EXIT_COIN_TIMEOUT_MS, exitCoin, plainCoin, type ExitCoin } from "./exitCoin";
import { observeExit } from "./exitReceipt";
import { exitSigner } from "./exitSigner";
import { exitStatusOf, exitUnavailable, type ExitStatus } from "./exitStatus";
import { connectRecoveryNode, RECOVERY_NODE_TIMEOUT } from "./recoveryNodeConnection";
import { transferDeadline } from "./transferDeadline";

/** `coin` is only for the words on the page. The call is built from `args` alone. */
export type ExitPlan = { args: ExitArguments; root: string; units: string; coin?: ExitCoin | null };
export type ExitQuote = { plan: ExitPlan; fee: string; feeCoin?: ExitCoin | null };
type Network = ExitNetwork | null;
type ChainState = Awaited<ReturnType<typeof accountState>>;

export class ExitGateError extends Error {
  constructor(readonly status: Exclude<ExitStatus, {state:"open"}>) { super(status.reason); }
}

function unavailable(error: unknown): never {
  throw new ExitGateError(exitUnavailable(error) as Extract<ExitStatus, {state:"unavailable"}>);
}

async function withNode<T>(network: Network, signal: AbortSignal, task: (api: ApiPromise, cfg: ExitNetwork) => Promise<T>) {
  signal.throwIfAborted();
  if (!network) return unavailable("Missing settlement chain settings");
  const node = await Promise.resolve().then(() => connectRecoveryNode(network.rpcUrl)).catch(unavailable);
  try {
    const api = await transferDeadline(() => node.ready, RECOVERY_NODE_TIMEOUT, signal).catch(unavailable);
    if (api.genesisHash.toHex().toLowerCase() !== network.genesisHash.toLowerCase()) return unavailable("Wrong network");
    return await task(api, network);
  } finally { void node.disconnect().catch(() => undefined); }
}

async function finalState(api: ApiPromise, cfg: ExitNetwork) {
  const head = (await api.rpc.chain.getFinalizedHead()).toHex();
  if (!depositHash(head)) throw Error("Invalid finalized head");
  const at = await api.at(head);
  const pallet = palletKey(cfg.pallet);
  if (String(at.consts[pallet]?.venueId) !== String(cfg.venueId)) throw Error("Wrong venue");
  const record = await exitRecord(api, cfg.pallet, head)();
  return { at, head, pallet, status: exitStatusOf(exitGate(record), record) };
}

export async function readExitGate(network: Network, signal: AbortSignal) {
  try {
    return await withNode(network, signal, async (api, cfg) => {
      const { at, status } = await transferDeadline(() => finalState(api, cfg), RECOVERY_NODE_TIMEOUT, signal);
      if (status.state !== "closed" || status.opensAt === null) return status;
      // The reason is known by now. A slow block time leaves out the time, not the reason.
      const blockTimeMs = await transferDeadline(() => blockTimeAt(api, at as unknown as ClockAt, Number(status.now)), EXIT_COIN_TIMEOUT_MS, signal)
        .catch(() => null);
      signal.throwIfAborted();
      const opensInMs = blockWaitMs(status.opensAt, status.now, blockTimeMs);
      return opensInMs === null ? status : { ...status, opensInMs };
    });
  } catch (error) { return exitUnavailable(error); }
}

async function accountState(api: ApiPromise, cfg: ExitNetwork, account: string) {
  const { at, head, pallet, status } = await finalState(api, cfg).catch(unavailable);
  if (status.state !== "open") throw new ExitGateError(status);
  const source = await exitChain(api, cfg.pallet, head)(account).catch(unavailable);
  const base = source.record?.summary;
  if (!base || source.record?.governance || base.snapshot_id !== status.snapshotId || !depositHash(base.balance_root))
    return unavailable("Invalid exit base");
  return { at, pallet, source, base };
}

function unpaid(marker: unknown, id: number) {
  if (marker === null) return true;
  if (!(typeof marker === "number" && Number.isSafeInteger(marker) && marker >= 0) &&
      !(typeof marker === "string" && /^(\d+|0x[0-9a-f]+)$/i.test(marker))) throw Error("Invalid paid marker");
  const against = BigInt(marker as string | number);
  if (against >= (1n << 64n)) throw Error("Invalid paid marker");
  return against < BigInt(id);
}

async function unitsDue(state: ChainState, args: ExitArguments) {
  const key = [args.account, assetArg(args.asset)];
  const paid = (await state.at.query[state.pallet].exited(key).catch(unavailable)).toJSON() as {leaf: unknown; deposits: unknown} | null;
  const leafDue = paid === null || unpaid(paid.leaf, args.snapshot_id);
  const depositsDue = paid === null || unpaid(paid.deposits, args.snapshot_id);
  let total = leafDue && args.leaf ? amount(args.leaf.free, "free") + amount(args.leaf.reserved, "reserved") : 0n;
  if (depositsDue) {
    const log = state.source.logs.find(row => row.asset === args.asset);
    for (const [nonce, units] of log?.entries ?? []) {
      if (nonce > state.base.last_ingress_nonce) total += amount(units, "deposit");
    }
  }
  return amount(total, "exit").toString();
}

export function prepareExit(network: Network, address: string, file: (() => Promise<Uint8Array>) | undefined, signal: AbortSignal) {
  const account = ss58(address.trim());
  return withNode(network, signal, (api, cfg) => transferDeadline(async stop => {
    const state = await accountState(api, cfg, account);
    stop.throwIfAborted();
    const args = file
      ? exitArguments(state.base, decodeLedger(await file()), account, state.source.logs)
      : await exitProofs({chain: async () => state.source, account,
          fetch: url => fetch(url, {signal: stop, credentials:"omit", redirect:"error", referrerPolicy:"no-referrer"})});
    const native = exitCoin(api, null, "native");
    const plans = await Promise.all(args.map(async args => {
      const [units, coin, own] = await Promise.all([unitsDue(state, args), exitCoin(api, state.at, args.asset), native]);
      return { args, root: state.base.balance_root, units, coin: plainCoin(args.asset, coin, own) };
    }));
    return plans.filter(plan => plan.units !== "0");
  }, 30_000, signal));
}

async function checkedCall(api: ApiPromise, cfg: ExitNetwork, plan: ExitPlan) {
  const { args } = plan;
  const state = await accountState(api, cfg, args.account);
  if (state.base.balance_root !== plan.root || state.base.snapshot_id !== args.snapshot_id ||
      await unitsDue(state, args) !== plan.units || plan.units === "0") throw Error("Exit changed");
  const asset = assetArg(args.asset);
  const proof = args.leaf && { leaf: { ...args.leaf, asset }, index: args.index, count: args.count, proof: args.proof };
  const tx = api.tx[state.pallet].exit(args.snapshot_id, args.account, asset, proof);
  const info = await tx.paymentInfo(args.account);
  return { tx, fee: amount(info.partialFee.toString(), "fee").toString() };
}

export function quoteExit(network: Network, plan: ExitPlan, signal: AbortSignal): Promise<ExitQuote> {
  return withNode(network, signal, (api, cfg) => transferDeadline(async () => {
    // The name runs beside the check that decides the payment, so it adds no time to it.
    const [{ fee }, feeCoin] = await Promise.all([checkedCall(api, cfg, plan), exitCoin(api, null, "native")]);
    return { plan, fee, feeCoin };
  }, RECOVERY_NODE_TIMEOUT, signal));
}

export function submitExit(network: Network, quote: ExitQuote, wallet: string, signal: AbortSignal) {
  return withNode(network, signal, async (api, cfg) => {
    const { plan } = quote;
    const { account, asset, snapshot_id } = plan.args;
    const approvedCall = () => transferDeadline(async () => {
      const { tx, fee } = await checkedCall(api, cfg, plan);
      if (BigInt(fee) > BigInt(quote.fee)) throw Error("Fee changed");
      return tx;
    }, RECOVERY_NODE_TIMEOUT, signal);
    await approvedCall();
    const signer = await transferDeadline(() => exitSigner(wallet, account), 120_000, signal);
    const tx = await approvedCall();
    const signed = await transferDeadline(() => tx.signAsync(account, { signer }), 120_000, signal);
    await approvedCall();
    signal.throwIfAborted();
    return observeExit(signed, { account, asset, snapshot_id, pallet: cfg.pallet });
  });
}
