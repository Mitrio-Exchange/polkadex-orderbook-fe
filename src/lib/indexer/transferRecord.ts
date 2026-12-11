import { assertChainIdentity, chainConnection, palletKey } from "@orderbook/core/utils/orderbookService/venue/chain";
import { transferDeadline } from "@orderbook/core/utils/orderbookService/venue/transferDeadline";
import { depositHash, depositInteger } from "@/lib/wallet/depositHistory";
import { recordTarget, type TransferTarget } from "@/lib/routes/transferRecord";
import type { VenueConfig } from "@/venue/config";
import { u8aToHex } from "@polkadot/util";
import { accountBytes } from "@/venue/codec";

type Network = Pick<VenueConfig, "rpcUrl" | "genesisHash" | "venueId" | "pallet">;
const invalid = () => new Error("Could not verify finalized transfer evidence");

export function readTransferRecord(config: Network, target: TransferTarget, signal?: AbortSignal) {
  return transferDeadline(async stop => {
    if (!recordTarget(target.kind, target.height, target.id)) throw invalid();
    const api = chainConnection(config.rpcUrl);
    await api.isReady;
    stop.throwIfAborted();
    assertChainIdentity(api, config);
    const chain = api.rpc.chain;
    const head = (await chain.getFinalizedHead()).toHex();
    if (!depositHash(head)) throw invalid();
    const finalized = await chain.getHeader(head);
    const finalizedHeight = finalized.number.toString();
    if (finalized.hash.toHex() !== head || !depositInteger(finalizedHeight) || BigInt(target.height) > BigInt(finalizedHeight)) throw invalid();
    const hash = (await chain.getBlockHash(target.height)).toHex();
    if (!depositHash(hash) || (target.height === finalizedHeight && hash !== head)) throw invalid();
    stop.throwIfAborted();
    const [{ block }, at] = await Promise.all([chain.getBlock(hash), api.at(hash)]);
    const pallet = palletKey(config.pallet);
    if (block.header.hash.toHex() !== hash || block.header.number.toString() !== target.height ||
      String(at.consts[pallet]?.venueId) !== String(config.venueId)) throw invalid();
    const [time, events] = await Promise.all([at.query.timestamp.now(), at.query.system.events()]);
    stop.throwIfAborted();
    const ms = time.toString();
    if (!depositInteger(ms) || !Number.isFinite(new Date(Number(ms)).getTime())) throw invalid();
    const [first, second] = target.id.split("-");
    const isDeposit = target.kind === "deposit";
    let eventIndex = Number(second);
    if (!isDeposit) {
      // Withdrawal ids name the snapshot and leaf. The leaf index is not an event position.
      const matches = events.flatMap(({ event }, i) =>
        event.section === pallet && event.method === "WithdrawalClaimed" &&
        String(event.data[0]) === first && String(event.data[1]) === second ? [i] : []);
      if (matches.length !== 1) throw invalid();
      eventIndex = matches[0];
    }
    const entry = events[eventIndex];
    if (entry?.event.section !== pallet || entry.event.method !== (isDeposit ? "Deposited" : "WithdrawalClaimed")) throw invalid();
    const data = entry.event.data;
    if (data.length !== (isDeposit ? 4 : 5)) throw invalid();
    const offset = isDeposit ? 0 : 2;
    const account = u8aToHex(accountBytes(String(data[offset])));
    const coin = data[offset + 1] as unknown as { type: string; value: { toString(): string } };
    const local = coin.type === "Local" ? coin.value.toString() : null;
    const asset = coin.type === "Native" ? "native" : depositInteger(local, 128) ? `local:${local}` : null;
    const units = String(data[offset + 2]);
    const nonce = isDeposit ? String(data[3]) : null;
    if (!asset || !depositInteger(units, 128) || (isDeposit && (!depositInteger(nonce) || nonce === "0"))) throw invalid();
    let extrinsicHash: string | null = null;
    if (entry.phase.isApplyExtrinsic) {
      const index = entry.phase.asApplyExtrinsic.toString();
      if (!depositInteger(index, 32)) throw invalid();
      const tx = block.extrinsics[Number(index)]?.hash.toHex();
      if (!depositHash(tx)) throw invalid();
      extrinsicHash = tx;
    } else if (!entry.phase.isInitialization && !entry.phase.isFinalization) throw invalid();
    return { hash, height: target.height, eventIndex, timeMs: Number(ms), extrinsicHash,
      account, asset, units, nonce, snapshot: isDeposit ? null : first, leaf: isDeposit ? null : second };
  }, 10_000, signal);
}
