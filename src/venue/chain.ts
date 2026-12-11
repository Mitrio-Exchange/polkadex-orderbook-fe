// The settlement pallet's storage behind a withdrawal's claim and the forced exit (pallet README,
// Storage; pallet spec §18.14 rulings 74, 76 and 82), read through the app's polkadot.js connection
// to VENUE_RPC_URL. The connection is the caller's: only its type is imported here.
import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { hexToString, isHex } from "@polkadot/util";

import { disputeThrough, type ClaimRecord } from "./claims";
import { ASSET } from "./codec";
import { VenueError } from "./errors";
import type { DepositLogs, ExitChain } from "./exit";
import type { ExitRecord } from "./exitGate";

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
  keys: () => Promise<{ args: Codec[] }[]>;
};

// A storage item or a constant of the pallet, by polkadot.js's name for it.
const named = <T>(root: unknown, pallet: string, name: string): T => {
  const found = (root as Record<string, Record<string, T> | undefined>)[palletKey(pallet)]?.[name];
  if (!found) throw new VenueError({ kind: "config", message: `the chain has no ${pallet}.${name}: check VENUE_PALLET` });
  return found;
};
const item = (query: unknown, pallet: string, name: string): Storage => named<Storage>(query, pallet, name);
const constant = (api: { consts: unknown }, pallet: string, name: string): bigint =>
  BigInt(named<Codec>(api.consts, pallet, name).toString());

// A snapshot record's status by name; null for no record.
const statusOf = (record: { status?: unknown } | null): ClaimRecord["status"] => {
  const status = typeof record?.status === "string" ? record.status.toLowerCase() : null;
  return status === "accepted" || status === "disputed" || status === "revoked" ? status : null;
};

// ClaimedIndex is an Option. A missing or incompatible marker cannot establish either outcome.
export function hasClaimedIndex(value: Codec): boolean {
  const isNone = (value as Codec & { isNone?: unknown })?.isNone;
  if (typeof isNone !== "boolean") throw new VenueError({ kind: "unavailable", message: "Could not read the collection marker." });
  return !isNone;
}

// Ruling 74: what the chain says about one leaf, the reads of the pallet's verify_claim, at the best
// block. ClaimedIndex is set by the verifiers' unsigned claim as by a claim by hand. Ruling 82: the
// open disputes, SnapshotNonce and MaxRevokeSpan say whether a dispute holds the slow lane.
export const claimRecord =
  (api: ApiPromise, pallet: string) =>
  async (leaf: { snapshot_id: number; index: number; asset: string }): Promise<ClaimRecord> => {
    await timed(api.isReady, "at all");
    const read = (name: string, ...keys: unknown[]) => item(api.query, pallet, name)(...keys);
    const id = leaf.snapshot_id;
    const [snapshot, dispute, claimed, paid, bps, pool, number, disputed, nonce] = await timed(
      Promise.all([
        read("snapshots", id),
        read("disputes", id),
        read("claimedIndex", id, leaf.index),
        read("fastLanePaid", id, assetArg(leaf.asset)),
        read("fastLaneBps"),
        read("pool", assetArg(leaf.asset)),
        (api.query as unknown as { system: { number: () => Promise<Codec> } }).system.number(),
        item(api.query, pallet, "disputes").keys(),
        read("snapshotNonce"),
      ]),
      `for snapshot ${id}`
    );
    const record = snapshot.toJSON() as Record<string, unknown> | null;
    const by = (dispute.toJSON() as { by?: unknown } | null)?.by;
    // The pallet's fast_lane_cap: FastLaneBps of the pool as it stands, less what the lane has paid.
    const room = (BigInt(bps.toString()) * BigInt(pool.toString())) / 10_000n - BigInt(paid.toString());
    return {
      status: statusOf(record),
      publicDispute: typeof by === "object" && by !== null && "public" in by,
      slowLaneOpensAt: big(record?.slowLaneOpensAt),
      claimsClosed: record?.claimsClosed === true,
      claimed: hasClaimedIndex(claimed),
      fastLaneRoom: room > 0n ? room : 0n,
      now: BigInt(number.toString()),
      disputePending: disputeThrough(id, {
        disputed: disputed.map((key) => Number(key.args[0].toString())),
        snapshotNonce: Number(nonce.toString()),
        maxRevokeSpan: Number(constant(api, pallet, "maxRevokeSpan")),
      }),
    };
  };

// VenueEndpoints' byte strings arrive as hex.
const text = (value: unknown): string =>
  typeof value === "string" ? (isHex(value) ? hexToString(value) : value) : "";

// The chain's state at its finalised head, and a timed read of the pallet's storage there.
const finalised = async (api: ApiPromise, pallet: string, anchor?: string) => {
  await timed(api.isReady, "at all");
  const head = anchor ?? await timed(api.rpc.chain.getFinalizedHead(), "for its finalised head");
  const at = await timed(api.at(head), "for its finalised state");
  const read = (name: string, ...keys: unknown[]) => timed(item(at.query, pallet, name)(...keys), `for ${name}`);
  return { at, read };
};

function exitUnsigned(value: unknown): bigint {
  if (!(typeof value === "number" && Number.isSafeInteger(value) && value >= 0) &&
      !(typeof value === "string" && /^(?:[0-9]+|0x[0-9a-f]+)$/i.test(value))) {
    throw new VenueError({ kind: "malformed", message: "Invalid unsigned exit value" });
  }
  const n = BigInt(value as string | number);
  if (n >= 1n << 64n) throw new VenueError({ kind: "malformed", message: "Exit value exceeds u64" });
  return n;
}

// The public proof format uses JS numbers for identifiers. Refuse values it cannot preserve exactly.
const exitInteger = (value: unknown): number => {
  const n = exitUnsigned(value);
  if (n > BigInt(Number.MAX_SAFE_INTEGER))
    throw new VenueError({ kind: "malformed", message: "Invalid exit record integer" });
  return Number(n);
};

const governanceBase = (kind: unknown): boolean => {
  if (String(kind).toLowerCase() === "operator") return false;
  if (String(kind).toLowerCase() === "governance") return true;
  throw new VenueError({ kind: "malformed", message: "Unknown exit base kind" });
};

// Ruling 76: the exit base and the account's deposits, read at the finalised head as `venue-verifier
// exit-proof` reads them: HighestLive, its Snapshots record, VenueEndpoints, and DepositLog of every
// asset in the Allowlist.
export const exitChain =
  (api: ApiPromise, pallet: string, anchor?: string): ExitChain =>
  async (account) => {
    const { at, read } = await finalised(api, pallet, anchor);
    const highest = exitInteger((await read("highestLive")).toString());
    const [snapshot, endpoints, listed] = await Promise.all([
      read("snapshots", highest),
      read("venueEndpoints"),
      timed(item(at.query, pallet, "allowlist").entries(), "for the allowlist"),
    ]);
    const logs: DepositLogs = await Promise.all(
      listed.map(async ([key]) => {
        const asset = assetText(key.args[0]);
        const rows = (await read("depositLog", [account, assetArg(asset)])) as unknown as [Codec, Codec][];
        return { asset, entries: rows.map(([nonce, amount]): [number, string] => [exitInteger(nonce.toString()), amount.toString()]) };
      })
    );
    const record = snapshot.toJSON() as { kind?: unknown; summary?: Record<string, unknown> } | null;
    const summary = record?.summary;
    const archiveUrl = text((endpoints.toJSON() as { archiveUrl?: unknown } | null)?.archiveUrl);
    if (!record || !summary) return { record: null, archiveUrl, logs };
    const base = {
      snapshot_id: exitInteger(summary.snapshotId),
      balance_root: String(summary.balanceRoot),
      last_ingress_nonce: exitInteger(summary.lastIngressNonce),
    };
    const governance = governanceBase(record.kind);
    return { record: { governance, summary: base }, archiveUrl, logs };
  };

// Ruling 82: what decides whether the forced exit is open, read at the finalised head as the pallet's
// exit_base reads it: Halted, HaltedSince, the ExitDelay constant, HighestLive's record and
// OpenDisputes, with the block's number. exitGate turns it into the block the exit opens at and why
// it is refused until then.
export const exitRecord = (api: ApiPromise, pallet: string, anchor?: string) => async (): Promise<ExitRecord> => {
  const { at, read } = await finalised(api, pallet, anchor);
  const highest = exitInteger((await read("highestLive")).toString());
  const [halted, since, snapshot, disputes, number] = await Promise.all([
    read("halted"),
    read("haltedSince"),
    read("snapshots", highest),
    read("openDisputes"),
    timed((at.query as unknown as { system: { number: () => Promise<Codec> } }).system.number(), "for its block"),
  ]);
  const record = snapshot.toJSON() as { kind?: unknown; status?: unknown; slowLaneOpensAt?: unknown } | null;
  const stopped = halted.toJSON();
  const start = since.toJSON();
  if (typeof stopped !== "boolean") throw new VenueError({ kind: "malformed", message: "Invalid halt flag" });
  return {
    halted: stopped,
    haltedSince: start === null ? null : exitUnsigned(start),
    exitDelay: exitUnsigned(named<Codec>(at.consts, pallet, "exitDelay").toString()),
    base: record && {
      snapshotId: highest,
      governance: governanceBase(record.kind),
      status: statusOf(record),
      slowLaneOpensAt: exitUnsigned(record.slowLaneOpensAt),
    },
    openDisputes: exitInteger(disputes.toString()),
    now: exitUnsigned(number.toString()),
  };
};
