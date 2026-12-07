// The venue's text forms and byte layouts (api.md §2, formats.md §1, §2 and §4), and the 32 bytes a
// signature covers (api.md §5).
import { hexToU8a, isHex, stringToU8a, u8aToHex } from "@polkadot/util";
import { blake2AsU8a, decodeAddress, encodeAddress } from "@polkadot/util-crypto";

import { toastTitle } from "@/lib/notify/toastTitle";

import { VenueError } from "./errors";
import { bool, concat, option, reader, u128, u32, u64, u8, uint, vec, type Reader } from "./scale";

const invalid = (message: string): never => {
  throw new VenueError({ kind: "invalid", message });
};

// api.md §2: accounts are SS58 on the wire, and the gateway renders sp_core's default, format 42.
export const GATEWAY_SS58 = 42;

const U128_MAX = (1n << 128n) - 1n;
const DIGITS = /^(0|[1-9][0-9]*)$/;

// api.md §2 and parse_u128: digits only, no sign, no leading zero, at most a u128.
export const amount = (value: bigint | string, field: string): bigint => {
  const n = typeof value === "bigint" ? value : DIGITS.test(value) ? BigInt(value) : -1n;
  return n >= 0n && n <= U128_MAX
    ? n
    : invalid(`${field} is not a whole number of smallest units: ${String(value)}`);
};

// api.md §2: ids and nonces travel as JSON numbers, so they must be exact in a double.
export const whole = (value: number, field: string): number =>
  Number.isSafeInteger(value) && value >= 0
    ? value
    : invalid(`${field} is not a whole number: ${String(value)}`);

export const accountBytes = (text: string, field = "account"): Uint8Array => {
  let bytes: Uint8Array;
  try {
    bytes = decodeAddress(text);
  } catch (error) {
    return invalid(`${field} is not an account (${toastTitle(error)}): ${text}`);
  }
  return bytes.length === 32 ? bytes : invalid(`${field} is not 32 bytes: ${text}`);
};

export const ss58 = (account: string | Uint8Array): string =>
  encodeAddress(typeof account === "string" ? accountBytes(account) : account, GATEWAY_SS58);

// Accounts compare by their 32 bytes, never by an SS58 spelling (UX learnings 7.6).
export const sameAccount = (a: string, b: string): boolean => ss58(a) === ss58(b);

// api.md §2: an asset is `native` or `local:<id>`, a market `<base>_<quote>`; canonical forms only.
const ASSET_TEXT = "(native|local:(0|[1-9][0-9]{0,38}))";
export const ASSET = new RegExp(`^${ASSET_TEXT}$`);
export const MARKET = new RegExp(`^${ASSET_TEXT}_${ASSET_TEXT}$`);

// formats.md §1, AssetId: Native is 00, Local(u128) is 01 then the id.
export const assetBytes = (text: string): Uint8Array =>
  text === "native"
    ? u8(0)
    : text.startsWith("local:")
      ? concat(u8(1), u128(amount(text.slice(6), "asset id")))
      : invalid(`${text} is not native or local:<id>`);

// formats.md §1, MarketId: base then quote.
export const marketBytes = (text: string): Uint8Array => {
  const [base, quote, extra] = text.split("_");
  return quote !== undefined && extra === undefined
    ? concat(assetBytes(base), assetBytes(quote))
    : invalid(`${text} is not a market id <base>_<quote>`);
};

export type Side = "buy" | "sell";
export type Tif = "gtc" | "ioc" | "fok";

// formats.md §4: Side and TimeInForce are one byte each, in declaration order.
const SIDES: Record<Side, number> = { buy: 0, sell: 1 };
const TIFS: Record<Tif, number> = { gtc: 0, ioc: 1, fok: 2 };

const code = (table: Record<string, number>, key: string, field: string): number =>
  Object.prototype.hasOwnProperty.call(table, key)
    ? table[key]
    : invalid(`${field} is not one of ${Object.keys(table).join(", ")}: ${key}`);

export type OrderTypeInput =
  | { type: "limit"; price: bigint | string; qty: bigint | string; tif: Tif; post_only?: boolean }
  | { type: "market"; qty: bigint | string };

export type OrderInput = {
  main: string;
  proxy: string;
  market: string;
  side: Side;
  order_type: OrderTypeInput;
  client_id?: string;
  nonce: number;
  expires_at_ms?: number | null;
};

export type CancelInput = { main: string; proxy: string; order_id: number; nonce: number };
export type BulkCancelInput = { main: string; proxy: string; market?: string | null; nonce: number };
export type WithdrawInput = { main: string; asset: string; amount: bigint | string; nonce: number };

// api.md §5.1: client_id is optional and defaults to sixteen zero bytes.
export const clientId = (hex?: string): Uint8Array =>
  hex === undefined
    ? new Uint8Array(16)
    : isHex(hex, 128)
      ? hexToU8a(hex)
      : invalid(`client_id is not 16 bytes of 0x hex: ${hex}`);

// formats.md §4, OrderType: Limit { price, qty, tif, post_only } is 00, Market { qty } is 01.
const orderTypeBytes = (t: OrderTypeInput): Uint8Array => {
  if (t.type === "market") return concat(u8(1), u128(amount(t.qty, "qty")));
  if (t.type !== "limit") return invalid("order_type is neither limit nor market");
  return concat(
    u8(0),
    u128(amount(t.price, "price")),
    u128(amount(t.qty, "qty")),
    u8(code(TIFS, t.tif, "tif")),
    bool(t.post_only === true)
  );
};

// formats.md §4, OrderRequest.
export const encodeOrder = (r: OrderInput): Uint8Array =>
  concat(
    accountBytes(r.main, "main"),
    accountBytes(r.proxy, "proxy"),
    marketBytes(r.market),
    u8(code(SIDES, r.side, "side")),
    orderTypeBytes(r.order_type),
    clientId(r.client_id),
    u64(whole(r.nonce, "nonce")),
    option(r.expires_at_ms, (ms) => u64(whole(ms, "expires_at_ms")))
  );

// formats.md §4, CancelRequest: order_id is the seq of the entry that created the order.
export const encodeCancel = (r: CancelInput): Uint8Array =>
  concat(
    accountBytes(r.main, "main"),
    accountBytes(r.proxy, "proxy"),
    u64(whole(r.order_id, "order_id")),
    u64(whole(r.nonce, "nonce"))
  );

// formats.md §4, BulkCancelRequest: no market means every market.
export const encodeBulkCancel = (r: BulkCancelInput): Uint8Array =>
  concat(
    accountBytes(r.main, "main"),
    accountBytes(r.proxy, "proxy"),
    option(r.market, marketBytes),
    u64(whole(r.nonce, "nonce"))
  );

// formats.md §4, WithdrawRequest: signed by main itself, so it carries no proxy.
export const encodeWithdraw = (r: WithdrawInput): Uint8Array =>
  concat(
    accountBytes(r.main, "main"),
    assetBytes(r.asset),
    u128(amount(r.amount, "amount")),
    u64(whole(r.nonce, "nonce"))
  );

// The pallet's ProxyScope, the key's limits: markets as GET /v1/markets names them, none meaning
// every market; a missing or null limit or expiry is none.
export type ScopeInput = {
  markets: string[];
  max_order_notional?: bigint | string | null;
  daily_notional?: bigint | string | null;
  expires_at?: number | null;
};

// Pallet spec §18.14 ruling 77: main authorises a sponsor to register it and add the trading key
// within scope until block expires_at. Main signs it, so main is not in it; no scope is unscoped.
export type RegisterInput = { main: string; proxy: string; scope?: ScopeInput | null; expires_at: number };

// The pallet's ProxyScope: markets, max_order_notional, daily_notional, expires_at, in that order.
const scopeBytes = (s: ScopeInput): Uint8Array =>
  concat(
    vec(s.markets, marketBytes),
    option(s.max_order_notional, (n) => u128(amount(n, "max_order_notional"))),
    option(s.daily_notional, (n) => u128(amount(n, "daily_notional"))),
    option(s.expires_at, (block) => u64(whole(block, "scope expires_at")))
  );

// Ruling 77, the pallet's registration_message: SCALE((proxy, scope: Option<ProxyScope>, expires_at: u64)).
export const encodeRegistration = (r: RegisterInput): Uint8Array =>
  concat(accountBytes(r.proxy, "proxy"), option(r.scope, scopeBytes), u64(whole(r.expires_at, "expires_at")));

// api.md §4 and §5, pallet spec §18.14 ruling 77: raw ASCII, no length prefix and no separator.
export const DOMAIN = {
  order: "venue-order",
  cancel: "venue-cancel",
  bulkCancel: "venue-bulk-cancel",
  withdraw: "venue-withdraw",
  session: "venue-session",
  register: "venue-register",
} as const;

export type Binding = { genesisHash: Uint8Array; venueId: number };

export const toBinding = (genesisHash: string, venueId: number): Binding => ({
  genesisHash: isHex(genesisHash, 256)
    ? hexToU8a(genesisHash)
    : invalid(`the genesis hash is not 32 bytes of 0x hex: ${genesisHash}`),
  venueId:
    Number.isInteger(venueId) && venueId >= 0 && venueId <= 0xffffffff
      ? venueId
      : invalid(`the venue id is not a u32: ${venueId}`),
});

// api.md §5 step 3: blake2_256(domain ++ genesis_hash ++ SCALE(venue_id: u32) ++ payload).
export const signingMessage = (domain: string, binding: Binding, payload: Uint8Array): Uint8Array =>
  blake2AsU8a(concat(stringToU8a(domain), binding.genesisHash, u32(binding.venueId), payload), 256);

export type WithdrawalLeaf = {
  index: number;
  withdrawal_id: { account: string; nonce: number };
  account: string;
  asset: string;
  amount: string;
};

const exact = (n: bigint, field: string): number =>
  n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : invalid(`${field} is beyond an exact number: ${n}`);

// formats.md §1, AssetId read back: 00 is native, 01 then a u128 is local:<id>.
export const readAsset = (r: Reader): string => {
  const tag = Number(r.uint(1));
  return tag === 0 ? "native" : tag === 1 ? `local:${r.uint(16)}` : invalid(`asset tag ${tag} is not an AssetId`);
};

// formats.md §1, Withdrawal: index, withdrawal_id { account, nonce }, account, asset, amount.
export const decodeWithdrawal = (hex: string): WithdrawalLeaf => {
  const r = reader(hexToU8a(hex));
  const index = Number(r.uint(4));
  const withdrawal_id = { account: ss58(r.take(32)), nonce: exact(r.uint(8), "withdrawal nonce") };
  const account = ss58(r.take(32));
  const asset = readAsset(r);
  const value = r.uint(16).toString();
  r.end();
  return { index, withdrawal_id, account, asset, amount: value };
};

// formats.md §2: an account's free and reserved balance of one asset in a snapshot's ledger.
export type LedgerLeaf = { account: string; asset: string; free: string; reserved: string };

// formats.md §2: SCALE((account, asset, free, reserved)), whose blake2_256 is the leaf's hash.
export const encodeLedgerLeaf = (l: LedgerLeaf): Uint8Array =>
  concat(accountBytes(l.account), assetBytes(l.asset), u128(amount(l.free, "free")), u128(amount(l.reserved, "reserved")));

// formats.md §9: an archive's snapshots/<id>/ledger.scale is SCALE(Vec<LedgerLeaf>), read to its end.
export const decodeLedger = (bytes: Uint8Array): LedgerLeaf[] => {
  const r = reader(bytes);
  const count = r.compact();
  const leaves: LedgerLeaf[] = [];
  for (let i = 0; i < count; i += 1) {
    const account = ss58(r.take(32));
    const asset = readAsset(r);
    leaves.push({ account, asset, free: r.uint(16).toString(), reserved: r.uint(16).toString() });
  }
  r.end();
  return leaves;
};

// formats.md §1, SnapshotSummary: four u64, three H256, a u32 and a u16, then state_root and, since
// pallet spec §18.14 ruling 79, outcomes_root, the root of the snapshot's order outcomes; 198 bytes.
// The operators sign it under "vsop-snapshot" through signingMessage; Snapshots(id) holds it.
export type SnapshotSummary = {
  snapshot_id: number;
  set_id: number;
  last_ingress_nonce: number;
  last_block: number;
  balance_root: string;
  order_log_hash: string;
  withdrawals_root: string;
  withdrawal_count: number;
  state_version: number;
  state_root: string;
  outcomes_root: string;
};

const root = (hex: string, field: string): Uint8Array =>
  isHex(hex, 256) ? hexToU8a(hex) : invalid(`${field} is not 32 bytes of 0x hex: ${hex}`);

export const encodeSummary = (s: SnapshotSummary): Uint8Array =>
  concat(
    u64(whole(s.snapshot_id, "snapshot_id")),
    u64(whole(s.set_id, "set_id")),
    u64(whole(s.last_ingress_nonce, "last_ingress_nonce")),
    u64(whole(s.last_block, "last_block")),
    root(s.balance_root, "balance_root"),
    root(s.order_log_hash, "order_log_hash"),
    root(s.withdrawals_root, "withdrawals_root"),
    u32(whole(s.withdrawal_count, "withdrawal_count")),
    uint(whole(s.state_version, "state_version"), 2),
    root(s.state_root, "state_root"),
    root(s.outcomes_root, "outcomes_root")
  );

// A summary's 198 bytes back to its fields, read to the last byte.
export const decodeSummary = (bytes: Uint8Array): SnapshotSummary => {
  const r = reader(bytes);
  const id = (field: string) => exact(r.uint(8), field);
  const hash = () => u8aToHex(r.take(32));
  const summary: SnapshotSummary = {
    snapshot_id: id("snapshot_id"),
    set_id: id("set_id"),
    last_ingress_nonce: id("last_ingress_nonce"),
    last_block: id("last_block"),
    balance_root: hash(),
    order_log_hash: hash(),
    withdrawals_root: hash(),
    withdrawal_count: Number(r.uint(4)),
    state_version: Number(r.uint(2)),
    state_root: hash(),
    outcomes_root: hash(),
  };
  r.end();
  return summary;
};
