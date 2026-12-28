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

export type RecordClaim = { account: string; asset: string; amount: string };
const claimKeys = ["wallet", "coin", "units"] as const;

/** What a link says that the record holds. Undefined: nothing. Null: something that cannot be read. */
export function recordClaim(search: URLSearchParams): RecordClaim | null | undefined {
  const values = claimKeys.map(key => search.getAll(key));
  if (values.every(found => !found.length)) return undefined;
  if (values.some(found => found.length !== 1)) return null;
  const [account, asset, amount] = values.map(([value]) => value);
  const local = /^local:(.+)$/.exec(asset)?.[1];
  return depositHash(account) && (asset === "native" || depositInteger(local, 128)) && depositInteger(amount, 128)
    ? { account: account.toLowerCase(), asset, amount } : null;
}

export function recordLink(config: Network, kind: TransferTarget["kind"], record: { blockNumber: string; id: string } & Partial<RecordClaim>): string | null {
  if (!depositHash(config.genesisHash) || !recordTarget(kind, record.blockNumber, record.id)) return null;
  // A send is found by its own reference. A deposit only by its place, so its link says what to find there.
  const { account, asset, amount } = record;
  const claim = kind === "deposit" && account && asset && amount
    ? "?" + new URLSearchParams({ wallet: account.toLowerCase(), coin: asset, units: amount }) : "";
  return [WALLET.activity, "record", config.genesisHash, String(config.venueId), encodeURIComponent(config.pallet),
    kind, record.blockNumber, record.id].join("/") + claim;
}
