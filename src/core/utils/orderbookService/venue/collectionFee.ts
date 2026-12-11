import type { ApiPromise } from "@polkadot/api";
import { COLLECT } from "@/copy/collect";
import { depositInteger } from "@/lib/wallet/depositHistory";
import { isClaimable } from "@/lib/wallet/claims";
import { sameAccount } from "@/venue/codec";
import type { VenueConfig } from "@/venue/config";
import type { Transaction } from "../types";
import { assertChainIdentity, type Extrinsic } from "./chain";
import { transferDeadline } from "./transferDeadline";
import { textUnits } from "./units";

export type CollectionLeaf = { index: number; asset: string; units: string };
export type CollectionTarget = { main: string; sid: number; leaves: CollectionLeaf[] };
export type CollectionReview = {
  main: string; snapshotId: number; leaves: CollectionLeaf[]; indexes: number[]; fee: string; available: string;
  fees: string[]; methods: string[]; genesisHash: string; venueId: number; pallet: string;
  specVersion: string; transactionVersion: string; decimals: number; symbol: string; quotedAt: number;
};
type Config = Pick<VenueConfig, "genesisHash" | "venueId" | "pallet" | "nativeDecimals" | "nativeSymbol">;
type Account = { withdrawals: () => Promise<Transaction[]>; claim: (leaf: CollectionLeaf & { snapshotId: number }) => Promise<Extrinsic> };
export const COLLECTION_FEE_AGE = 60_000;
const fail = (message: string): never => { throw Error(message); };
const units = (value: unknown) => {
  const text = String(value);
  if (!depositInteger(text, 128)) return fail(COLLECT.quoteFailed);
  return BigInt(text);
};
const version = (api: ApiPromise) => {
  const specVersion = String(api.runtimeVersion.specVersion);
  const transactionVersion = String(api.runtimeVersion.transactionVersion);
  if (![specVersion, transactionVersion].every(v => depositInteger(v, 32))) return fail(COLLECT.quoteFailed);
  return { specVersion, transactionVersion };
};

export function prepareCollection(config: Config, connection: Promise<ApiPromise>, account: Account, target: CollectionTarget) {
  return transferDeadline(async stop => {
    const { main, sid, leaves } = target;
    if (!main || !Number.isSafeInteger(sid) || sid < 0 || !leaves.length ||
      !Number.isSafeInteger(config.nativeDecimals) || config.nativeDecimals < 0 || config.nativeDecimals > 38 ||
      !config.nativeSymbol.trim()) return fail(COLLECT.quoteFailed);
    const api = await connection;
    stop.throwIfAborted();
    assertChainIdentity(api, config);
    const runtime = version(api);
    const [rows, balance, properties] = await Promise.all([
      account.withdrawals(), api.query.system.account(main), api.rpc.system.properties(),
    ]);
    const symbols = properties.tokenSymbol;
    const places = properties.tokenDecimals;
    if (symbols.isSome || places.isSome) {
      if (!symbols.isSome || !places.isSome || symbols.unwrap().length !== 1 || places.unwrap().length !== 1 ||
        String(symbols.unwrap()[0]) !== config.nativeSymbol || String(places.unwrap()[0]) !== String(config.nativeDecimals))
        return fail(COLLECT.quoteFailed);
    }
    const free = units(balance.data.free);
    const minFree = units(api.consts.balances.existentialDeposit) - units(balance.data.reserved);
    const frozen = units(balance.data.frozen);
    const floor = frozen > minFree ? frozen : minFree;
    const available = free > floor ? free - floor : 0n;
    const indexes = leaves.map(l => l.index);
    if (new Set(indexes).size !== leaves.length) return fail(COLLECT.quoteChanged);
    const calls: Extrinsic[] = [];
    const methods: string[] = [];
    const fees: string[] = [];
    let total = 0n;
    for (const leaf of leaves) {
      stop.throwIfAborted();
      const found = rows.filter(row => row.snapshot_id === sid && row.index === leaf.index);
      const row = found[0];
      if (found.length !== 1 || !Number.isSafeInteger(leaf.index) || leaf.index < 0 || !isClaimable(row.status) ||
        !depositInteger(leaf.units, 128) || leaf.units === "0" || row.asset?.id !== leaf.asset || !row.amountText ||
        !Number.isInteger(row.asset.decimal) || row.asset.decimal < 0 || row.asset.decimal > 38 ||
        textUnits(row.amountText, row.asset.decimal)?.toString() !== leaf.units) return fail(COLLECT.quoteChanged);
      const call = await account.claim({ snapshotId: sid, ...leaf });
      stop.throwIfAborted();
      const payment = await call.paymentInfo(main, { tip: 0 });
      const method = call.method.toHex();
      if (!/^0x(?:[0-9a-f]{2})+$/i.test(method)) return fail(COLLECT.quoteFailed);
      const fee = units(payment.partialFee);
      total += fee;
      calls.push(call); fees.push(fee.toString()); methods.push(method);
    }
    const after = version(api);
    if (runtime.specVersion !== after.specVersion || runtime.transactionVersion !== after.transactionVersion)
      return fail(COLLECT.quoteChanged);
    const review: CollectionReview = { main, snapshotId: sid, leaves, indexes, fees, methods, ...runtime,
      genesisHash: config.genesisHash, venueId: config.venueId, pallet: config.pallet, decimals: config.nativeDecimals,
      symbol: config.nativeSymbol, quotedAt: Date.now(), fee: total.toString(), available: available.toString() };
    return { review, calls };
  }, 15_000);
}

export function assertCollectionReview(review: CollectionReview, current: CollectionReview, now: number, onlyLeaf?: number) {
  const withinAge = (t: number) => Number.isSafeInteger(t) && t <= now && now - t < COLLECTION_FEE_AGE;
  if (!withinAge(review.quotedAt) || !withinAge(current.quotedAt) || !sameAccount(review.main, current.main) ||
    review.snapshotId !== current.snapshotId || review.genesisHash !== current.genesisHash || review.venueId !== current.venueId ||
    review.pallet !== current.pallet || review.specVersion !== current.specVersion || review.transactionVersion !== current.transactionVersion ||
    review.symbol !== current.symbol || review.decimals !== current.decimals || units(current.available) < BigInt(current.fee) ||
    units(review.available) < BigInt(review.fee) || BigInt(current.fee) > BigInt(review.fee)) return fail(COLLECT.quoteChanged);
  const indexes = onlyLeaf === undefined ? review.indexes : [review.indexes[onlyLeaf]];
  if (indexes.length !== current.indexes.length || current.indexes.some((index, i) => {
    const j = onlyLeaf ?? i;
    return index !== indexes[i] || current.methods[i] !== review.methods[j] || BigInt(current.fees[i]) > BigInt(review.fees[j]);
  })) return fail(COLLECT.quoteChanged);
}
