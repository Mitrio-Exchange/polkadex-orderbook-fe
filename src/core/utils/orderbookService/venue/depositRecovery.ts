import type { ApiPromise } from "@polkadot/api";
import type { EventRecord } from "@polkadot/types/interfaces";
import type { ISubmittableResult, Registry } from "@polkadot/types/types";
import { sameAccount } from "@/venue/codec";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { depositHash, depositInteger, parseDepositHistory, moreDepositHistory, DEPOSIT_HISTORY_PAGE, type DepositHistory } from "@/lib/wallet/depositHistory";
import type { DepositConfig, DepositObservation, SavedDeposit } from "@/lib/wallet/depositRecovery";
import { palletKey } from "./chain";
import { transferDeadline } from "./transferDeadline";
import { depositReceipt } from "./depositSubmission";

const equal = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const invalid = (): never => { throw Error(T.checkFailed); };
async function anchor(api: ApiPromise, config: DepositConfig, signal: AbortSignal, mismatch: string = T.readNetwork) {
  await api.isReady; signal.throwIfAborted();
  if (!equal(api.genesisHash.toHex(), config.genesisHash)) throw Error(mismatch);
  const head = await api.rpc.chain.getFinalizedHead(); signal.throwIfAborted();
  const hash = head.toHex(); if (!depositHash(hash)) return invalid();
  const header = await api.rpc.chain.getHeader(hash); signal.throwIfAborted();
  const height = header.number.toString();
  if (!depositInteger(height) || !equal(header.hash.toHex(), hash)) return invalid();
  const at = await api.at(hash); signal.throwIfAborted();
  if (at.consts[palletKey(config.pallet)]?.venueId?.toString() !== String(config.venueId)) throw Error(mismatch);
  return { beforeBlock: height, beforeHash: hash };
}
export const readDepositAnchor = (api: ApiPromise, config: DepositConfig, signal?: AbortSignal) =>
  transferDeadline(stop => anchor(api, config, stop, T.network), 10_000, signal);

// Search only finalized ancestry, in bounded pages. Recheck saved anchors at
// this node. No matching transaction means unknown, never safe to repeat.
export const readDepositReceipt = (api: ApiPromise, config: DepositConfig, a: SavedDeposit, signal?: AbortSignal): Promise<DepositObservation> =>
  transferDeadline(async stop => {
    const head = await anchor(api, config, stop);
    if (!depositHash(a.hash) || !depositHash(a.beforeHash) || !depositInteger(a.beforeBlock) || BigInt(head.beforeBlock) < BigInt(a.beforeBlock)) return invalid();
    const before = await api.rpc.chain.getBlockHash(a.beforeBlock); stop.throwIfAborted();
    if (!equal(before.toHex(), a.beforeHash)) return invalid();
    const saved = parseDepositHistory(a.history, a.beforeBlock);
    const unknown = { state: "unknown" as const, hash: a.hash };
    if (saved) {
      if (BigInt(saved.headBlock) > BigInt(head.beforeBlock)) return invalid();
      const oldHead = await api.rpc.chain.getBlockHash(saved.headBlock); stop.throwIfAborted();
      if (!equal(oldHead.toHex(), saved.headHash)) return invalid();
      if (moreDepositHistory(saved)) {
        const cursor = await api.rpc.chain.getBlockHash(saved.nextBlock); stop.throwIfAborted();
        if (!equal(cursor.toHex(), saved.nextHash)) return invalid();
      } else if (saved.headBlock === head.beforeBlock) return { outcome: unknown, history: saved };
    }
    let history: DepositHistory = saved && moreDepositHistory(saved) ? saved : {
      floorBlock: saved?.headBlock ?? a.beforeBlock, headBlock: head.beforeBlock, headHash: head.beforeHash,
      nextBlock: head.beforeBlock, nextHash: head.beforeHash,
    };
    for (let count = 0; count < DEPOSIT_HISTORY_PAGE && moreDepositHistory(history); count++) {
      stop.throwIfAborted(); const cursor = history.nextHash;
      const { block } = await api.rpc.chain.getBlock(cursor); stop.throwIfAborted();
      if (block.header.number.toString() !== history.nextBlock || !equal(block.header.hash.toHex(), cursor)) return invalid();
      const matches = block.extrinsics.map((tx, index) => ({ tx, index })).filter(({ tx }) => equal(tx.hash.toHex(), a.hash));
      if (matches.length > 1) return invalid();
      const next = { ...history, nextBlock: (BigInt(history.nextBlock) - 1n).toString(), nextHash: block.header.parentHash.toHex() };
      if (!depositHash(next.nextHash)) return invalid();
      if (matches.length) {
        const { tx, index } = matches[0]; const args = tx.method.args;
        const asset = args[0] as unknown as { type: string; value: { toString(): string } };
        const id = asset?.type === "Native" ? "native" : asset?.type === "Local" ? `local:${asset.value.toString()}` : null;
        if (!tx.isSigned || !sameAccount(tx.signer.toString(), a.main) || tx.method.section !== palletKey(config.pallet) ||
          tx.method.method !== "deposit" || args.length !== 2 || id !== a.assetId || args[1].toString() !== a.units) return invalid();
        const at = await api.at(cursor); stop.throwIfAborted();
        const events = await at.query.system.events() as unknown as Iterable<EventRecord>; stop.throwIfAborted();
        const outcome = depositReceipt({ txHash: tx.hash, txIndex: index, events: Array.from(events),
          status: { asFinalized: { toHex: () => cursor } } } as ISubmittableResult, a.hash,
        { main: a.main, assetId: a.assetId, units: a.units, pallet: config.pallet }, (at as unknown as { registry?: Registry }).registry);
        // Do not advance past a matching transaction without its exact outcome.
        if (outcome.state !== "finalized" && outcome.state !== "failed") return invalid();
        return { outcome, history: next };
      }
      history = next;
    }
    return { outcome: unknown, history };
  }, 10_000, signal);
