import { assertChainIdentity, chainConnection, palletKey } from "@orderbook/core/utils/orderbookService/venue/chain";
import { depositEventNonce } from "@orderbook/core/utils/orderbookService/venue/depositSubmission";
import { transferDeadline } from "@orderbook/core/utils/orderbookService/venue/transferDeadline";
import { depositHash } from "@/lib/wallet/depositHistory";
import type { VenueConfig } from "@/venue/config";
import type { IndexedDeposit } from "./types";

type Network = Pick<VenueConfig, "rpcUrl" | "genesisHash" | "venueId" | "pallet">;

// The history contract publishes the event position but omits its ingress nonce.
export function readIndexedDepositNonce(config: Network, record: IndexedDeposit, signal?: AbortSignal): Promise<string> {
  return transferDeadline(async stop => {
    const invalid = () => new Error("Deposit event does not match the finalized network record");
    const api = chainConnection(config.rpcUrl);
    await api.isReady;
    stop.throwIfAborted();
    assertChainIdentity(api, config);
    const chain = api.rpc.chain;
    const head = (await chain.getFinalizedHead()).toHex();
    if (!depositHash(head)) throw invalid();
    const finalized = await chain.getHeader(head);
    if (finalized.hash.toHex() !== head || BigInt(record.blockNumber) > BigInt(finalized.number.toString())) throw invalid();
    const hash = (await chain.getBlockHash(record.blockNumber)).toHex();
    if (!depositHash(hash) || (record.blockNumber === finalized.number.toString() && hash !== head)) throw invalid();
    stop.throwIfAborted();
    const [{ block }, at] = await Promise.all([chain.getBlock(hash), api.at(hash)]);
    const pallet = palletKey(config.pallet);
    if (block.header.hash.toHex() !== hash || block.header.number.toString() !== record.blockNumber ||
        String(at.consts[pallet]?.venueId) !== String(config.venueId)) throw invalid();
    const [time, events] = await Promise.all([at.query.timestamp.now(), at.query.system.events()]);
    const parts = /^(0|[1-9][0-9]*)-(0|[1-9][0-9]*)$/.exec(record.id);
    if (time.toString() !== String(record.timeMs) || parts?.[1] !== record.blockNumber || !Number.isSafeInteger(Number(parts[2]))) throw invalid();
    const entry = events[Number(parts[2])];
    if (entry?.event.section !== pallet || entry.event.method !== "Deposited") throw invalid();
    if (record.extrinsicHash && (!entry.phase.isApplyExtrinsic ||
        block.extrinsics[Number(entry.phase.asApplyExtrinsic.toString())]?.hash.toHex() !== record.extrinsicHash)) throw invalid();
    const nonce = depositEventNonce(entry.event.data, { main: record.account, assetId: record.asset, units: record.amount });
    if (!nonce) throw invalid();
    return nonce;
  }, 10_000, signal);
}
