import { depositHash, depositInteger } from "@/lib/wallet/depositHistory";
import type { VenueConfig } from "@/venue/config";
import { WALLET } from "./wallet";

type Network = Pick<VenueConfig, "genesisHash" | "venueId" | "pallet">;
export type TransferTarget = { kind: "deposit" | "withdrawal"; height: string; id: string };
export const transferRecordRoute = WALLET.activity + "/record/:genesis/:venue/:pallet/:kind/:height/:id";

export function recordTarget(kind?: string, height?: string, id?: string): TransferTarget | null {
  if ((kind !== "deposit" && kind !== "withdrawal") || !depositInteger(height) || !id || id.length > 32) return null;
  const [first, second, extra] = id.split("-");
  if (extra !== undefined || !depositInteger(first) || !depositInteger(second, 32) || (kind === "deposit" && first !== height)) return null;
  return { kind, height, id };
}

export function recordLink(config: Network, kind: TransferTarget["kind"], record: { blockNumber: string; id: string }): string | null {
  if (!depositHash(config.genesisHash) || !recordTarget(kind, record.blockNumber, record.id)) return null;
  return [WALLET.activity, "record", config.genesisHash, String(config.venueId), encodeURIComponent(config.pallet),
    kind, record.blockNumber, record.id].join("/");
}
