// The settlement pallet's storage behind the forced exit (pallet README, Storage; pallet spec
// §18.14 ruling 76), read through the app's polkadot.js connection to VENUE_RPC_URL. The
// connection is the caller's: only its type is imported here.
import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { hexToString, isHex } from "@polkadot/util";

import { ASSET } from "./codec";
import { VenueError } from "./errors";
import type { DepositLogs, ExitChain } from "./exit";

// polkadot.js names a pallet in lower camel case: VenueSettlement is api.query.venueSettlement.
export const palletKey = (pallet: string): string => pallet.charAt(0).toLowerCase() + pallet.slice(1);

// api.md §2 text as the pallet's AssetId: native is Native, local:<id> is Local(id).
export const assetArg = (asset: string): { Native: null } | { Local: string } => {
  if (!ASSET.test(asset)) throw new VenueError({ kind: "invalid", message: `${asset} is not an asset` });
  return asset === "native" ? { Native: null } : { Local: asset.slice("local:".length) };
};

// The pallet's AssetId back as api.md §2 text.
const assetText = (codec: Codec): string => {
  const e = codec as unknown as { type: string; value: Codec };
  return e.type === "Native" ? "native" : `local:${e.value.toString()}`;
};

// A u64 or u128 as polkadot.js renders it in JSON: a number, or hex once it is large.
const big = (value: unknown): bigint | null =>
  typeof value === "number" || (typeof value === "string" && value !== "") ? BigInt(value) : null;

// A read the node never answers is a network error, not a screen that waits for ever.
const timed = <T>(read: Promise<T>, what: string, ms = 20_000): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    const message = `the venue chain did not answer ${what}`;
    timer = setTimeout(() => reject(new VenueError({ kind: "network", message })), ms);
  });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
};

type Storage = ((...keys: unknown[]) => Promise<Codec>) & {
  entries: () => Promise<[{ args: Codec[] }, Codec][]>;
};

const item = (query: unknown, pallet: string, name: string): Storage => {
  const found = (query as Record<string, Record<string, Storage> | undefined>)[palletKey(pallet)]?.[name];
  if (!found) throw new VenueError({ kind: "config", message: `the chain has no ${pallet}.${name}: check VENUE_PALLET` });
  return found;
};

// VenueEndpoints' byte strings arrive as hex.
const text = (value: unknown): string =>
  typeof value === "string" ? (isHex(value) ? hexToString(value) : value) : "";

// Ruling 76: the exit base and the account's deposits, read at the finalised head as `venue-verifier
// exit-proof` reads them: HighestLive, its Snapshots record, VenueEndpoints, and DepositLog of every
// asset in the Allowlist.
export const exitChain =
  (api: ApiPromise, pallet: string): ExitChain =>
  async (account) => {
    await timed(api.isReady, "at all");
    const head = await timed(api.rpc.chain.getFinalizedHead(), "for its finalised head");
    const at = await timed(api.at(head), "for its finalised state");
    const read = (name: string, ...keys: unknown[]) => timed(item(at.query, pallet, name)(...keys), `for ${name}`);
    const highest = Number((await read("highestLive")).toString());
    const [snapshot, endpoints, listed] = await Promise.all([
      read("snapshots", highest),
      read("venueEndpoints"),
      timed(item(at.query, pallet, "allowlist").entries(), "for the allowlist"),
    ]);
    const logs: DepositLogs = await Promise.all(
      listed.map(async ([key]) => {
        const asset = assetText(key.args[0]);
        const rows = (await read("depositLog", [account, assetArg(asset)])) as unknown as [Codec, Codec][];
        return { asset, entries: rows.map(([nonce, amount]): [number, string] => [Number(nonce.toString()), amount.toString()]) };
      })
    );
    const record = snapshot.toJSON() as { kind?: unknown; summary?: Record<string, unknown> } | null;
    const summary = record?.summary;
    const archiveUrl = text((endpoints.toJSON() as { archiveUrl?: unknown } | null)?.archiveUrl);
    if (!record || !summary) return { record: null, archiveUrl, logs };
    const base = {
      snapshot_id: Number(big(summary.snapshotId)),
      balance_root: String(summary.balanceRoot),
      last_ingress_nonce: Number(big(summary.lastIngressNonce)),
    };
    const governance = String(record.kind).toLowerCase() === "governance";
    return { record: { governance, summary: base }, archiveUrl, logs };
  };
