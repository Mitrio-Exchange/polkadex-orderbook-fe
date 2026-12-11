import type { VenueConfig } from "@/venue/config";
import type { IndexedDeposit } from "./types";
import { readTransferRecord } from "./transferRecord";

type Network = Pick<VenueConfig, "rpcUrl" | "genesisHash" | "venueId" | "pallet">;

// The history contract publishes the event position but omits its ingress nonce.
export async function readIndexedDepositNonce(config: Network, record: IndexedDeposit, signal?: AbortSignal): Promise<string> {
  const event = await readTransferRecord(config, { kind: "deposit", height: record.blockNumber, id: record.id }, signal);
  if (!event.nonce || event.timeMs !== record.timeMs || event.account !== record.account.toLowerCase() ||
    event.asset !== record.asset || event.units !== record.amount || (record.extrinsicHash && event.extrinsicHash !== record.extrinsicHash)) {
    throw new Error("Deposit event does not match the finalized network record");
  }
  return event.nonce;
}
