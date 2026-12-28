// The chain the venue settles on (VENUE_RPC_URL), through @polkadot/api: an asset's metadata
// (pallet_assets Metadata), the settlement pallet's registry, keys, deposit log and claim records,
// what an account holds, and the calls the funding wallet signs (pallet README; api.md §7, §11).
// Types for the storage and calls of a standard runtime (system, balances, assets), as this one has.
import "@polkadot/api/augment";
import { hexToString, isHex } from "@polkadot/util";
import { ApiPromise, WsProvider } from "@polkadot/api";
import type { SubmittableExtrinsic } from "@polkadot/api/types";
import type { Codec } from "@polkadot/types/types";
import { base58Decode, checkAddressChecksum, decodeAddress, encodeAddress } from "@polkadot/util-crypto";

import { exitRecord as venueExitRecord, hasClaimedIndex } from "@/venue/chain";
import { disputeThrough } from "@/venue/claims";
import { ASSET, MARKET, type ScopeInput } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import type { ExitRecord } from "@/venue/exitGate";

import { historyHash, historyHeight } from "@/lib/account/removalHistory";
import type { Asset } from "../types";
import { blockTimeReader } from "./blockTime";
import { haltReader } from "./halt";
import { palletKey } from "./palletKey";
export { palletKey } from "./palletKey";
import { unitsText } from "./units";
import { CHAIN_TYPES } from "./bareExtrinsic";

export type Extrinsic = SubmittableExtrinsic<"promise">;

// An allowlisted asset: deposits stop when it is disabled, withdrawals never do (pallet types.rs).
export type Listed = { asset: string; cap: bigint; enabled: boolean };
// One deposit the pallet still logs, since the last snapshot, by its ingress nonce (pallet spec §18.5).
export type LoggedDeposit = { asset: string; ingressNonce: bigint; amount: bigint; logReadBlock?: string };
// What the chain says about one leaf (pallet `verify_claim`): its snapshot's status and slow lane,
// whether claims are closed, whether the leaf was paid, and the fast lane's room now; and whether a
// dispute holds the slow lane (venue ruling 82, `disputeThrough`), none when left out.
export type ClaimRecord = {
  status: "accepted" | "disputed" | "revoked" | null;
  publicDispute: boolean;
  slowLaneOpensAt: bigint | null;
  claimsClosed: boolean;
  claimed: boolean;
  fastLaneRoom: bigint;
  now: bigint;
  disputePending?: boolean;
};

export type WalletHoldings = { total: Map<string, string>; spendable: Map<string, string> };

const isBalanceUnit = (value: bigint | undefined): value is bigint =>
  typeof value === "bigint" && value >= 0n && value < (1n << 128n);

// The reads this module makes, so a test can stand in for a node.
export type TradeSnapshotTarget = { genesis: string; snapshotId: string; blockNumber?: string };
export type TradeSnapshotAnchor = {
  snapshotId: string; blockNumber: string;
  outcomesRoot: string; finalizedHash: string; finalizedHeight: string; archiveUrl?: string;
  status: "accepted" | "disputed" | "revoked"; governance: false;
};

export type TradeSnapshotPage = {
  first: string | null; last: string | null; finalizedHash: string; finalizedHeight: string; records: TradeSnapshotAnchor[];
};

// A codec can encode a large u64 as hexadecimal in JSON. Never round through a JS number.
function snapshotInteger(value: unknown): string | null {
  if (typeof value === "number") return Number.isSafeInteger(value) && value >= 0 ? String(value) : null;
  if (typeof value === "string" && /^0x[0-9a-f]{1,16}$/i.test(value)) return BigInt(value).toString();
  return historyHeight(value) ? value : null;
}

function operatorRecord(stored: Codec, snapshotId: string, finalizedHash: string, finalizedHeight: string): TradeSnapshotAnchor | null {
  const record = stored.toJSON() as { kind?: string; status?: string; acceptedAt?: unknown;
    summary?: { snapshotId?: unknown; outcomesRoot?: unknown } } | null;
  if (record === null || record?.kind?.toLowerCase() === "governance") return null;
  const blockNumber = snapshotInteger(record?.acceptedAt);
  const outcomesRoot = record?.summary?.outcomesRoot;
  const status = record?.status?.toLowerCase();
  if (record?.kind?.toLowerCase() !== "operator" || !historyHash(outcomesRoot) ||
      (status !== "accepted" && status !== "disputed" && status !== "revoked") ||
      snapshotInteger(record.summary?.snapshotId) !== snapshotId || blockNumber === null ||
      BigInt(blockNumber) > BigInt(finalizedHeight)) {
    throw new VenueError({ kind: "malformed", message: "No matching finalized operator snapshot." });
  }
  return { snapshotId, blockNumber, finalizedHash, finalizedHeight, outcomesRoot, status, governance: false };
}

export type ChainReader = {
  tradeSnapshotPage: (target: { genesis: string; before?: string }) => Promise<TradeSnapshotPage>;
  tradeSnapshotAnchor: (target: TradeSnapshotTarget, options?: { archive: boolean }) => Promise<TradeSnapshotAnchor>;
  assetMeta: (id: bigint) => Promise<{ symbol: string; name: string; decimals: number } | null>;
  ownerOf: (proxy: string) => Promise<string | null>;
  proxiesOf: (main: string) => Promise<string[]>;
  registered: (main: string) => Promise<boolean>;
  allowlist: () => Promise<Listed[]>;
  walletHoldings: (main: string, assets: Asset[]) => Promise<WalletHoldings>;
  holdings: (main: string, assets: Asset[]) => Promise<Map<string, string>>;
  depositLog: (main: string, assets: string[]) => Promise<LoggedDeposit[]>;
  /** How long a block takes, or null when the network does not show it. */
  blockTimeMs?(): Promise<number | null>;
  /** Whether the network has recorded a halt, or null when it does not show it. */
  halted?(): Promise<boolean | null>;
  claimRecord: (leaf: { snapshotId: number; index: number; asset: string }) => Promise<ClaimRecord>;
  // Venue ruling 82: what decides whether the forced exit is open, at the finalised head
  // (src/venue/chain.ts exitRecord, which times each read itself).
  exitRecord: () => Promise<ExitRecord>;
};
// The calls the funding wallet signs; the hooks sign and send them.
export type ChainCalls = {
  register: () => Promise<Extrinsic>;
  addProxy: (proxy: string, scope?: ScopeInput) => Promise<Extrinsic>;
  batch: (calls: Extrinsic[]) => Promise<Extrinsic | null>;
  removeProxy: (proxy: string) => Promise<Extrinsic>;
  deposit: (asset: string, units: bigint) => Promise<Extrinsic>;
  claimWithdrawal: (snapshotId: number, withdrawal: string, proof: string[]) => Promise<Extrinsic>;
};

// An address in the SS58 format another was written in, so the app's string comparisons hold.
export const inFormatOf = (asked: string, address: string): string => {
  let prefix = 42;
  try {
    prefix = checkAddressChecksum(base58Decode(asked))[3];
  } catch (error) {
    if (!/^0x/.test(asked)) throw error;
  }
  return encodeAddress(decodeAddress(address), prefix);
};

// api.md §2 text as the pallet's `AssetId`: `native` is Native, `local:<id>` is Local(id).
export const assetArg = (asset: string): { Native: null } | { Local: string } => {
  if (!ASSET.test(asset)) throw new VenueError({ kind: "invalid", message: `${asset} is not an asset` });
  return asset === "native" ? { Native: null } : { Local: asset.slice("local:".length) };
};

export const scopeArgument = (scope: ScopeInput) => ({
  markets: scope.markets.map((id) => {
    if (!MARKET.test(id)) throw new VenueError({ kind: "invalid", message: "A market in this device's limits is not valid." });
    const [base, quote] = id.split("_");
    return [assetArg(base), assetArg(quote)];
  }),
  maxOrderNotional: scope.max_order_notional?.toString() ?? null,
  dailyNotional: scope.daily_notional?.toString() ?? null,
  expiresAt: scope.expires_at ?? null,
});
// The pallet's `AssetId` back as api.md §2 text.
const assetText = (codec: Codec): string => {
  const e = codec as unknown as { type: string; value: Codec };
  return e.type === "Native" ? "native" : `local:${e.value.toString()}`;
};
// A u128 or a block number as polkadot.js renders it in JSON: a number, or hex when it is large.
const big = (value: unknown): bigint | null =>
  typeof value === "number" || (typeof value === "string" && value !== "") ? BigInt(value) : null;

const timed = <T>(read: Promise<T>, what: string, ms = 20_000): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    const message = `the venue chain did not answer ${what}`;
    timer = setTimeout(() => reject(new VenueError({ kind: "network", message })), ms);
  });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
};

const connections = new Map<string, ApiPromise>();

// One connection per endpoint for the whole app, made on first use: the venue service's reads and
// writes, and the chain provider the screens read (providers/public/nativeApi).
export const chainConnection = (rpcUrl: string): ApiPromise => {
  let api = connections.get(rpcUrl);
  if (!api) {
    api = new ApiPromise({ provider: new WsProvider(rpcUrl), noInitWarn: true, types: CHAIN_TYPES });
    // An error event with no listener is thrown by the emitter. The chain provider and `timed`
    // report the failure; the socket reconnects by itself.
    api.on("error", () => undefined);
    connections.set(rpcUrl, api);
  }
  return api;
};

// Whether the runtime has utility.batchAll, so several calls take one signature, all or none.
export const batches = (api: ApiPromise | undefined): boolean => typeof api?.tx.utility?.batchAll === "function";

// pallet_balances' ExistentialDeposit, what an account must keep to stay open, in whole native
// tokens; null until the connection has the chain's metadata.
export const existentialDepositText = (api: ApiPromise | undefined, decimals: number): string | null => {
  const units = api?.consts.balances?.existentialDeposit?.toString();
  return units && /^\d+$/.test(units) && Number.isSafeInteger(decimals) && decimals >= 0 && decimals <= 38
    ? unitsText(units, decimals) : null;
};
export const existentialDeposit = (api: ApiPromise | undefined, decimals: number): number | null => {
  const text = existentialDepositText(api, decimals);
  return text === null ? null : Number(text);
};

type Storage = ((...keys: unknown[]) => Promise<Codec>) & {
  entries: () => Promise<[{ args: Codec[] }, Codec][]>;
  keys: () => Promise<{ args: Codec[] }[]>;
};

type ChainIdentity = {genesisHash: string; venueId: number; pallet: string};

export function assertChainIdentity(api: ApiPromise, expected: ChainIdentity) {
  if (api.genesisHash.toHex().toLowerCase() !== expected.genesisHash.toLowerCase() ||
      String(api.consts[palletKey(expected.pallet)]?.venueId) !== String(expected.venueId)) {
    throw new VenueError({kind: "config", message: "The node does not match VENUE_GENESIS_HASH, VENUE_PALLET and VENUE_ID"});
  }
}

export const chainReader = (rpcUrl: string, expected: ChainIdentity): { reader: ChainReader; calls: ChainCalls } => {
  const {pallet} = expected;
  const ready = async () => {
    const api = await chainConnection(rpcUrl).isReady;
    assertChainIdentity(api, expected);
    return api;
  };
  const blockTime = blockTimeReader(ready);
  const halted = haltReader(ready, pallet);
  const named = <K extends "query" | "tx" | "consts">(api: Pick<ApiPromise, K>, kind: K, name: string) => {
    const found = (api[kind] as unknown as Record<string, Record<string, unknown>>)[palletKey(pallet)]?.[name];
    if (!found) throw new VenueError({ kind: "config", message: `the chain has no ${pallet}.${name}: check VENUE_PALLET` });
    return found;
  };
  const entry = async (name: string) => named(await ready(), "query", name) as Storage;
  const json = async (name: string, ...keys: unknown[]) =>
    (await (await entry(name))(...keys)).toJSON() as Record<string, unknown> | null;
  const call = (name: string, ...args: unknown[]): Promise<Extrinsic> =>
    timed(
      ready().then((api) => (named(api, "tx", name) as (...a: unknown[]) => Extrinsic)(...args)),
      `for the ${name} call`
    );

  async function finalizedVenue() {
    const api = await ready();
    const head = await api.rpc.chain.getFinalizedHead();
    const finalizedHash = head.toHex();
    if (!historyHash(finalizedHash)) throw new VenueError({ kind: "malformed", message: "Invalid finalized block hash." });
    const at = await api.at(head);
    if (String(named(at, "consts", "venueId")) !== String(expected.venueId)) {
      throw new VenueError({ kind: "config", message: "The finalized block belongs to another venue." });
    }
    const finalizedHeight = (await at.query.system.number()).toString();
    if (!historyHeight(finalizedHeight)) throw new VenueError({ kind: "malformed", message: "Invalid finalized block height." });
    return { at, finalizedHeight, finalizedHash };
  }

  const reader: ChainReader = {
    async tradeSnapshotPage({ genesis, before }) {
      if (!historyHash(genesis) || genesis.toLowerCase() !== expected.genesisHash.toLowerCase() ||
          (before !== undefined && (!historyHeight(before) || BigInt(before) <= 1n))) {
        throw new VenueError({ kind: "invalid", message: "Invalid snapshot search." });
      }
      return timed(finalizedVenue().then(async ({ at, finalizedHash, finalizedHeight }) => {
        const tip = (await (named(at, "query", "snapshotNonce") as Storage)()).toString();
        if (!historyHeight(tip) || (before !== undefined && BigInt(before) > BigInt(tip))) {
          throw new VenueError({ kind: "malformed", message: "Invalid snapshot search range." });
        }
        const first = before === undefined ? BigInt(tip) : BigInt(before) - 1n;
        if (first === 0n) return { first: null, last: null, finalizedHash, finalizedHeight, records: [] };
        const last = first > 8n ? first - 7n : 1n;
        const snapshots = named(at, "query", "snapshots") as Storage;
        const reads: Promise<TradeSnapshotAnchor | null>[] = [];
        for (let n = first; n >= last; n--) {
          const id = n.toString();
          reads.push(snapshots(id).then(row => operatorRecord(row, id, finalizedHash, finalizedHeight)));
        }
        const records = (await Promise.all(reads)).filter(row => row !== null);
        return { first: first.toString(), last: last.toString(), finalizedHash, finalizedHeight, records };
      }), "for the finalized snapshot list");
    },
    async tradeSnapshotAnchor({ genesis, snapshotId, blockNumber }, options) {
      if (!historyHash(genesis) || genesis.toLowerCase() !== expected.genesisHash.toLowerCase() ||
          !historyHeight(snapshotId) || (blockNumber !== undefined && !historyHeight(blockNumber))) {
        throw new VenueError({ kind: "invalid", message: "Invalid indexed snapshot reference." });
      }
      return timed(finalizedVenue().then(async ({ at, finalizedHash, finalizedHeight }) => {
        const stored = await (named(at, "query", "snapshots") as Storage)(snapshotId);
        const anchor = operatorRecord(stored, snapshotId, finalizedHash, finalizedHeight);
        if (!anchor || (blockNumber !== undefined && anchor.blockNumber !== blockNumber)) {
          throw new VenueError({ kind: "malformed", message: "No matching finalized operator snapshot." });
        }
        if (options?.archive && anchor.status === "accepted" && !/^0x0{64}$/i.test(anchor.outcomesRoot)) {
          const endpoints = await (named(at, "query", "venueEndpoints") as Storage)();
          const raw = (endpoints.toJSON() as { archiveUrl?: unknown } | null)?.archiveUrl;
          if (typeof raw === "string") anchor.archiveUrl = isHex(raw) ? hexToString(raw) : raw;
        }
        return anchor;
      }), "for the finalized trade snapshot");
    },
    assetMeta: (id) =>
      timed(
        ready().then(async (api) => {
          const meta = await api.query.assets.metadata(id);
          const symbol = meta.symbol.toUtf8();
          return symbol ? { symbol, name: meta.name.toUtf8() || symbol, decimals: meta.decimals.toNumber() } : null;
        }),
        `for asset ${id}`
      ),
    ownerOf: async (proxy) => {
      const record = await timed(json("proxyOwner", proxy), "for a trading key's account");
      return record && typeof record.main === "string" ? inFormatOf(proxy, record.main) : null;
    },
    proxiesOf: async (main) => {
      const info = await timed(json("accounts", main), "for an account's trading keys");
      const proxies = Array.isArray(info?.proxies) ? (info.proxies as string[]) : [];
      return proxies.map((proxy) => inFormatOf(main, proxy));
    },
    registered: async (main) => (await timed(json("accounts", main), "for an account's registration")) !== null,
    // The settlement pallet's registry: every asset it takes, and whether its deposits are open.
    allowlist: () =>
      timed(
        entry("allowlist").then(async (map) =>
          (await map.entries()).map(([key, value]) => {
            const config = value.toJSON() as { cap?: unknown; enabled?: unknown } | null;
            return { asset: assetText(key.args[0]), cap: big(config?.cap) ?? 0n, enabled: config?.enabled === true };
          })
        ),
        "for the assets it takes"
      ),
    holdings: async (main, assets) => (await reader.walletHoldings(main, assets)).spendable,
    walletHoldings: (main, assets) =>
      timed(
        ready().then(async (api) => {
          const spendable = new Map<string, string>();
          const total = new Map<string, string>();
          for (const asset of assets) {
            if (asset.id === "native") {
              const { data } = await api.query.system.account(main);
              const free = data.free?.toBigInt();
              const frozen = data.frozen?.toBigInt();
              const reserved = data.reserved?.toBigInt();
              if (!isBalanceUnit(free)) continue;
              // Frozen units are already part of the account. Add reserved units once.
              if (isBalanceUnit(reserved) && isBalanceUnit(free + reserved)) {
                total.set(asset.id, unitsText(free + reserved, asset.decimal));
              }
              if (isBalanceUnit(frozen)) {
                spendable.set(asset.id, unitsText(free > frozen ? free - frozen : 0n, asset.decimal));
              }
            } else {
              const account = await api.query.assets.account(BigInt(asset.id.slice("local:".length)), main);
              const amount = unitsText(account.isSome ? account.unwrap().balance.toBigInt() : 0n, asset.decimal);
              total.set(asset.id, amount);
              spendable.set(asset.id, amount);
            }
          }
          return { total, spendable };
        }),
        "for an account's balances"
      ),
    depositLog: (main, assets) =>
      timed(
        ready().then(async (api) => {
          // A snapshot can prune the log between assets. Read them all at the same finalized block.
          const logReadBlock = (await api.rpc.chain.getFinalizedHead()).toHex();
          const at = await api.at(logReadBlock);
          const log = named(at, "query", "depositLog") as Storage;
          const out: LoggedDeposit[] = [];
          for (const asset of assets) {
            const rows = (await log([main, assetArg(asset)])) as unknown as [Codec, Codec][];
            for (const [nonce, amount] of rows) {
              out.push({ asset, ingressNonce: BigInt(nonce.toString()), amount: BigInt(amount.toString()), logReadBlock });
            }
          }
          return out;
        }),
        "for an account's deposits"
      ),
    claimRecord: ({ snapshotId, index, asset }) =>
      timed(
        Promise.all([
          json("snapshots", snapshotId),
          json("disputes", snapshotId),
          entry("claimedIndex").then((q) => q(snapshotId, index)),
          entry("fastLanePaid").then((q) => q(snapshotId, assetArg(asset))),
          entry("fastLaneBps").then((q) => q()),
          entry("pool").then((q) => q(assetArg(asset))),
          ready().then((api) => api.query.system.number()),
          entry("disputes").then((q) => q.keys()),
          entry("snapshotNonce").then((q) => q()),
          ready().then((api) => named(api, "consts", "maxRevokeSpan")),
        ]).then(([record, dispute, claimed, paid, bps, pool, number, disputed, nonce, span]) => {
          const status = typeof record?.status === "string" ? record.status.toLowerCase() : null;
          const by = dispute?.by;
          // pallet `fast_lane_cap`: FastLaneBps of the pool as it stands now, less what the lane paid.
          const cap = (BigInt(bps.toString()) * BigInt(pool.toString())) / 10_000n;
          const room = cap - BigInt(paid.toString());
          return {
            status: status === "accepted" || status === "disputed" || status === "revoked" ? status : null,
            publicDispute: typeof by === "object" && by !== null && "public" in by,
            slowLaneOpensAt: big(record?.slowLaneOpensAt),
            claimsClosed: record?.claimsClosed === true,
            claimed: hasClaimedIndex(claimed),
            fastLaneRoom: room > 0n ? room : 0n,
            now: BigInt(number.toString()),
            disputePending: disputeThrough(snapshotId, {
              disputed: disputed.map((key) => Number(key.args[0].toString())),
              snapshotNonce: Number(nonce.toString()),
              maxRevokeSpan: Number(String(span)),
            }),
          };
        }),
        `for snapshot ${snapshotId}`
      ),
    halted,
    // Only for "about how long": a slow or failed read is unknown, never an error on the screen.
    blockTimeMs: () => timed(blockTime(), "for the block time", 3_000).catch(() => null),
    exitRecord: () => timed(ready().then(api => venueExitRecord(api, pallet)()), "for the exit state"),
  };

  const calls: ChainCalls = {
    register: () => call("register"),
    // Legacy callers may omit scope. Device setup always supplies reviewed limits.
    addProxy: (proxy, scope) => call("addProxy", proxy, scope ? scopeArgument(scope) : null),
    // One extrinsic for the calls where the runtime batches them, else null: each is then sent alone.
    batch: (list) =>
      timed(
        ready().then((api) => (batches(api) ? api.tx.utility.batchAll(list) : null)),
        "for a batch"
      ),
    removeProxy: (proxy) => call("removeProxy", proxy),
    deposit: (asset, units) => call("deposit", assetArg(asset), units.toString()),
    // api.md §7: the leaf's SCALE goes into the call as it stands, with its proof bottom up.
    claimWithdrawal: (snapshotId, withdrawal, proof) => call("claimWithdrawal", snapshotId, withdrawal, proof),
  };

  return { reader, calls };
};
