import type { ApiPromise } from "@polkadot/api";
import type { VenueConfig } from "@/venue/config";
import { sameAccount, ss58 } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { palletKey } from "./chain";
import type { DeviceLink } from "@/lib/account/deviceRemoval";
import { readRemovalReceipt, type RemovalLookup } from "./removalReceipt";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";

export type DeviceScope = {
  markets: string[];
  perOrder: string | null;
  rolling: string | null;
  expiresAt: string | null;
};
export type DeviceAccess = { address: string; scope: DeviceScope | null };
export type DeviceAccessSnapshot = {
  main: string;
  block: string;
  maxProxies: number;
  dailyWindow: string;
  devices: DeviceAccess[];
};

const invalid = (): never => { throw new VenueError({ kind: "config", message: "The network's device access records could not be read." }); };
const fields = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object") return invalid();
  return value as Record<string, unknown>;
};
const unsigned = (value: unknown, bits: number): string => {
  const text = String(value);
  if (!/^(0|[1-9][0-9]*)$/.test(text) || BigInt(text) >= 1n << BigInt(bits)) return invalid();
  return text;
};
const option = (value: unknown): unknown | null => {
  const o = fields(value);
  if (typeof o.isSome !== "boolean" || typeof o.unwrap !== "function") return invalid();
  return o.isSome ? o.unwrap() : null;
};
const list = (value: unknown): unknown[] => {
  if (!value || typeof value !== "object" || !(Symbol.iterator in value)) return invalid();
  return Array.from(value as Iterable<unknown>);
};
const optionalNumber = (value: unknown, bits: number) => {
  const n = option(value);
  return n === null ? null : unsigned(n, bits);
};
const asset = (value: unknown): string => {
  const a = fields(value);
  if (a.type === "Native") return "native";
  if (a.type === "Local") return `local:${unsigned(a.value, 128)}`;
  return invalid();
};
const scopeOf = (value: unknown): DeviceScope | null => {
  const scope = option(value);
  if (scope === null) return null;
  const s = fields(scope);
  return {
    markets: list(s.markets).map((market) => {
      const pair = list(market);
      if (pair.length !== 2) return invalid();
      return `${asset(pair[0])}_${asset(pair[1])}`;
    }),
    perOrder: optionalNumber(s.maxOrderNotional, 128),
    rolling: optionalNumber(s.dailyNotional, 128),
    expiresAt: optionalNumber(s.expiresAt, 64),
  };
};

type BindingConfig = Pick<VenueConfig, "genesisHash" | "pallet" | "venueId">;
const mismatch = (): never => { throw new VenueError({ kind: "config", reason: "removal_node_identity", message: T.nodeNetwork }); };
const finalized = async (api: ApiPromise, config: BindingConfig, signal: AbortSignal) => {
  await api.isReady;
  signal.throwIfAborted();
  if (api.genesisHash.toHex().toLowerCase() !== config.genesisHash.toLowerCase()) return mismatch();
  const head = await api.rpc.chain.getFinalizedHead();
  signal.throwIfAborted();
  const [at, header] = await Promise.all([api.at(head), api.rpc.chain.getHeader(head)]);
  signal.throwIfAborted();
  const key = palletKey(config.pallet);
  const pallet = at.query[key];
  if (!pallet?.accounts || !pallet.proxyOwner ||
    String(at.consts[key]?.venueId) !== String(config.venueId)) return mismatch();
  return { at, key, pallet, head: String(head), block: unsigned(header.number, 64) };
};
const boundedRead = async <T>(read: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> => {
  signal?.throwIfAborted();
  const stop = new AbortController();
  const abort = () => stop.abort(signal?.reason);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new VenueError({ kind: "network", message: "The network did not answer the device access check." })), 15_000);
    });
    return await Promise.race([read(stop.signal), cancelled]);
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
};

// Public reads only. Accounts, ProxyOwner, and constants all come from the same
// finalized state. A missing field is a read failure, never an unlimited scope.
export const readDeviceAccess = (
  api: ApiPromise, config: BindingConfig, main: string
): Promise<DeviceAccessSnapshot> => boundedRead(async (signal) => {
    const { at, key, pallet, block } = await finalized(api, config, signal);
    const constants = at.consts[key];
    if (!constants) return invalid();
    const maxProxies = Number(unsigned(constants.maxProxies, 32));
    const dailyWindow = unsigned(constants.dailyWindow, 64);
    const account = option(await pallet.accounts(main));
    const addresses = account === null ? [] : list(fields(account).proxies).map((a) => ss58(String(a)));
    if (new Set(addresses).size !== addresses.length) return invalid();
    const devices = await Promise.all(addresses.map(async (address) => {
      const record = option(await pallet.proxyOwner(address));
      if (record === null) return invalid();
      const r = fields(record);
      if (!sameAccount(String(r.main), main)) return invalid();
      return { address, scope: scopeOf(r.scope) };
    }));
    return { main, block, maxProxies, dailyWindow, devices };
});

export const readDeviceLink = (api: ApiPromise, config: BindingConfig, main: string, proxy: string, request?: RemovalLookup, signal?: AbortSignal): Promise<DeviceLink> => boundedRead(async (readSignal) => {
  const { pallet, block, head } = await finalized(api, config, readSignal);
  readSignal.throwIfAborted();
  const [accountValue, ownerValue] = await Promise.all([pallet.accounts(main), pallet.proxyOwner(proxy)]);
  readSignal.throwIfAborted();
  const account = option(accountValue);
  const owner = option(ownerValue);
  const listed = account !== null && list(fields(account).proxies).some((a) => sameAccount(String(a), proxy));
  let linked: boolean;
  if (owner === null && !listed) linked = false;
  else if (owner !== null && listed && sameAccount(String(fields(owner).main), main)) linked = true;
  else return invalid();
  return request ? { linked, block, ...await readRemovalReceipt(api, head, { ...request, main, proxy, pallet: config.pallet }, readSignal) } : { linked, block };
}, signal);
