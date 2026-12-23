import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";
import { u8aToHex } from "@polkadot/util";
import { encodeRegistration, sameAccount, toBinding, type ScopeInput } from "@/venue/codec";
import type { VenueConfig } from "@/venue/config";
import { VenueError } from "@/venue/errors";
import { registerWithSponsor } from "@/venue/sponsor";
import type { VenueKey } from "@/venue/signer";
import type { VenueRest } from "@/venue/rest";
import { palletKey, type ChainCalls, type Extrinsic } from "./chain";
import { readSetupReceipt, type SetupTransaction } from "./setupReceipt";
export { scopeArgument } from "./chain";

export type DeviceRequest = { main: string; proxy: string; scope: ScopeInput };
export type DeviceSetupFacts = {
  block: number; dailyWindow: number; blockTimeMs: number | null;
  registered: boolean; sponsorEligible: boolean; deposit: string;
};
export type DeviceApproval = { scope: ScopeInput; mode: "sponsored" | "direct"; checkOnly?: boolean };
type RegistrationRecord = { main: string; scopeHex: string };
type BindingConfig = Pick<VenueConfig, "genesisHash" | "pallet"> & Partial<Pick<VenueConfig, "venueId">>;

const fail = (kind: "config" | "invalid" | "network" | "forbidden", message: string, reason?: string): never => {
  throw new VenueError({ kind, message, reason });
};
const bounded = async <T>(operation: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new VenueError({ kind: "network", message: "The network did not answer the setup check." })), 15_000);
    })]);
  } finally { clearTimeout(timer); }
};
const integer = (codec: { toString(): string } | undefined): number => {
  const n = Number(codec?.toString());
  if (!Number.isSafeInteger(n) || n < 0) return fail("config", "The network's setup limits could not be read.");
  return n;
};

const finalized = async (api: ApiPromise, config: BindingConfig) => {
  await api.isReady;
  if (api.genesisHash.toHex().toLowerCase() !== config.genesisHash.toLowerCase()) {
    return fail("config", "This connection is for a different network.");
  }
  const head = await api.rpc.chain.getFinalizedHead();
  const [at, header] = await Promise.all([api.at(head), api.rpc.chain.getHeader(head)]);
  const pallet = at.query[palletKey(config.pallet)];
  if (!pallet) return fail("config", "This network has no configured exchange pallet.");
  if (config.venueId !== undefined && String((at.consts ?? api.consts)[palletKey(config.pallet)]?.venueId) !== String(config.venueId)) {
    return fail("config", "This connection is for a different exchange.");
  }
  return { at, pallet, block: integer(header.number) };
};

/**
 * Measuring the block time when the chain publishes none.
 *
 * A development chain can run with no BABE constant and a timestamp minimum
 * period of 0, so no constant says how long a block takes. The chain's own
 * clock still does: `timestamp.now` at the finalized head, and 25, 50, 75 and
 * 100 blocks before it.
 *
 * A person reads the result, as hours and days, before approving a key. An
 * average hides a stall: 11.5 hours stopped would turn a 12 hour limit into
 * about 840. So the four quarters must agree, and anything that prevents the
 * measurement, or makes it doubtful or slow, keeps the block time unknown. The
 * review then says it could not check, rather than guessing.
 */
export const MEASURE_BLOCKS = 100;
const QUARTER = MEASURE_BLOCKS / 4;
/** The quarters may differ by this share of the shortest: a late block passes, a stall does not. */
const QUARTERS_AGREE = 0.1;
/** Well inside the setup check's own limit, so a slow measurement never fails the setup. */
const MEASURE_TIMEOUT_MS = 3_000;
type ClockAt = { query: { timestamp?: { now?: () => Promise<Codec> } } };
const measuredBlockTime = async (api: ApiPromise, at: ClockAt, block: number): Promise<number | null> => {
  // Genesis has no timestamp, so the earliest block read is block 1.
  if (block <= MEASURE_BLOCKS) return null;
  const timeAt = async (state: ClockAt): Promise<number> => Number((await state.query.timestamp?.now?.())?.toString());
  const timeBefore = async (blocks: number): Promise<number> =>
    timeAt(await api.at(await api.rpc.chain.getBlockHash(block - blocks)) as unknown as ClockAt);
  const measure = async (): Promise<number | null> => {
    const times = await Promise.all([timeAt(at), ...[1, 2, 3, 4].map((quarters) => timeBefore(quarters * QUARTER))]);
    if (!times.every((time) => Number.isSafeInteger(time))) return null;
    const quarters = times.slice(1).map((time, i) => times[i] - time);
    const shortest = Math.min(...quarters);
    if (shortest <= 0 || Math.max(...quarters) - shortest > shortest * QUARTERS_AGREE) return null;
    return Math.round((times[0] - times[4]) / MEASURE_BLOCKS);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([measure(), new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), MEASURE_TIMEOUT_MS);
    })]);
  } catch {
    return null;
  } finally { clearTimeout(timer); }
};

// All registration and eligibility reads use one finalized state, never the best unconfirmed head.
export const readDeviceSetup = (api: ApiPromise, config: BindingConfig, main: string): Promise<DeviceSetupFacts> => bounded((async () => {
  const { at, pallet, block } = await finalized(api, config);
  const constants = (at.consts ?? api.consts)[palletKey(config.pallet)];
  if (!constants?.registrationDeposit || !constants?.proxyDeposit || !constants?.dailyWindow) {
    return fail("config", "This network's setup costs or limits are not available.");
  }
  const blockTime = (at.consts ?? api.consts).babe?.expectedBlockTime;
  const minimumPeriod = (at.consts ?? api.consts).timestamp?.minimumPeriod;
  const published = blockTime ? integer(blockTime) : minimumPeriod ? integer(minimumPeriod) * 2 : 0;
  // Beside the account reads, not after them. It never rejects.
  const blockTimeMs = published > 0 ? published : measuredBlockTime(api, at as unknown as ClockAt, block);
  const [account, minimums] = await Promise.all([pallet.accounts(main), pallet.sponsorMinimum()]);
  const registered = (account as unknown as { isSome: boolean }).isSome;
  const qualifies = await Promise.all(Array.from(minimums as unknown as Iterable<[
    { type: string; value: Codec }, Codec
  ]>, async ([asset, minimum]) => {
    let balance: bigint;
    if (asset.type === "Native") {
      const record = await at.query.system.account(main);
      balance = BigInt((record as unknown as { data: { free: Codec } }).data.free.toString());
    } else if (asset.type === "Local") {
      const record = await at.query.assets.account(asset.value.toString(), main) as unknown as {
        isSome: boolean; unwrap(): { balance: Codec };
      };
      balance = record.isSome ? BigInt(record.unwrap().balance.toString()) : 0n;
    } else return false;
    return balance >= BigInt(minimum.toString());
  }));
  return {
    block, registered, sponsorEligible: qualifies.some(Boolean), dailyWindow: integer(constants.dailyWindow),
    blockTimeMs: await blockTimeMs,
    deposit: (BigInt(constants.proxyDeposit.toString()) + (registered ? 0n : BigInt(constants.registrationDeposit.toString()))).toString(),
  };
})());

export const readDeviceRegistration = (api: ApiPromise, config: BindingConfig, proxy: string): Promise<RegistrationRecord | null> => bounded((async () => {
  const { pallet } = await finalized(api, config);
  const value = await pallet.proxyOwner(proxy) as unknown as {
    isSome: boolean; unwrap(): { main: Codec; scope: Codec };
  };
  if (!value.isSome) return null;
  const record = value.unwrap();
  // Option.toHex omits its Some/None byte. Compare the complete SCALE encoding.
  return { main: record.main.toString(), scopeHex: u8aToHex(record.scope.toU8a()) };
})());

export const confirmDevice = async (request: DeviceRequest, deps: {
  read: (proxy: string) => Promise<RegistrationRecord | null>;
  wait?: () => Promise<void>; attempts?: number;
}): Promise<void> => {
  // Reuse the signed SCALE encoder: the scope follows the 32-byte key and precedes the u64 expiry.
  const encoded = encodeRegistration({ ...request, expires_at: 0 });
  const expected = u8aToHex(encoded.slice(32, -8));
  const attempts = deps.attempts ?? 12;
  for (let i = 0; i < attempts; i += 1) {
    const record = await deps.read(request.proxy);
    if (record) {
      if (!sameAccount(record.main, request.main) || record.scopeHex.toLowerCase() !== expected) {
        return fail("forbidden", "The installed trading permissions do not match the ones you chose.", "setup_mismatch");
      }
      return;
    }
    if (i + 1 < attempts) await (deps.wait?.() ?? new Promise<void>((resolve) => setTimeout(resolve, 2500)));
  }
  return fail("network", "The network has not confirmed this device's setup yet.", "setup_pending");
};

export const createDeviceRegistration = (deps: {
  config: VenueConfig; api: () => ApiPromise; rest: VenueRest; calls: ChainCalls;
}) => {
  const info = (main: string) => readDeviceSetup(deps.api(), deps.config, main);
  const read = (proxy: string) => readDeviceRegistration(deps.api(), deps.config, proxy);
  const transactions = async (request: DeviceRequest, registered: boolean) => {
    const add = await deps.calls.addProxy(request.proxy, request.scope);
    if (registered) return [add];
    const register = await deps.calls.register();
    const batch = await deps.calls.batch([register, add]);
    return batch ? [batch] : [register, add];
  };
  return {
    info,
    check: async (request: DeviceRequest, transaction?: SetupTransaction) => {
      const stop = new AbortController();
      try { return await bounded((async () => {
        const api = deps.api();
        const record = await read(request.proxy);
        stop.signal.throwIfAborted();
        if (record) {
          await confirmDevice(request, { read: async () => record, attempts: 1 });
          return { state: "ready" as const, transaction };
        }
        if (!transaction) return { state: "pending" as const, transaction };
        const head = await api.rpc.chain.getFinalizedHead();
        stop.signal.throwIfAborted();
        const result = await readSetupReceipt(api, head.toHex(), { ...transaction, main: request.main, pallet: deps.config.pallet }, stop.signal);
        // Do not save a cursor past a terminal receipt: another tab/reload must recheck it.
        if (result.receipt === "failed") return { state: "retry" as const, reason: result.reason!, transaction };
        if (result.receipt === "success" && transaction.step === "register") {
          return { state: "retry" as const, reason: "setup_incomplete" as const, transaction };
        }
        return { state: "pending" as const, transaction: result.receipt ? transaction : { ...transaction, history: result.history } };
      })()); } finally { stop.abort(); }
    },
    estimate: async (request: DeviceRequest): Promise<string> => {
      const context = await info(request.main);
      const calls = await transactions(request, context.registered);
      const fees = await Promise.all(calls.map((call) => bounded(call.paymentInfo(request.main))));
      return fees.reduce((sum, fee) => sum + BigInt(fee.partialFee.toString()), 0n).toString();
    },
    register: async (request: DeviceRequest, options: {
      main: VenueKey; mode: DeviceApproval["mode"]; send: (call: Extrinsic, beforeBlock: number) => Promise<void>; checkOnly?: boolean;
    }): Promise<void> => {
      // Copy before the first await so editing a field cannot change what a pending wallet request signs.
      const frozen: DeviceRequest = {
        main: request.main, proxy: request.proxy,
        scope: { ...request.scope, markets: [...request.scope.markets] },
      };
      if (options.checkOnly) return confirmDevice(frozen, { read });
      const context = await info(frozen.main);
      if (!frozen.scope.markets.length || !frozen.scope.expires_at || frozen.scope.expires_at <= context.block) {
        return fail("invalid", "Review this device's trading limits again.");
      }
      // A known registration may be the result of an earlier lost response. Never submit it twice.
      if (await read(frozen.proxy)) return confirmDevice(frozen, { read, attempts: 1 });
      if (options.mode === "sponsored") {
        if (!context.sponsorEligible) return fail("forbidden", "This wallet does not meet a sponsor's minimum.", "below_sponsor_minimum");
        await registerWithSponsor({
          rest: deps.rest, binding: toBinding(deps.config.genesisHash, deps.config.venueId),
          enabled: deps.config.sponsoredRegistration,
        }, options.main, { ...frozen, expires_at: context.block + 10 });
      } else {
        for (const call of await transactions(frozen, context.registered)) await options.send(call, context.block);
      }
      try { await confirmDevice(frozen, { read }); }
      catch (error) {
        if (error instanceof VenueError && error.reason === "setup_mismatch") throw error;
        // Once sent, a later read/configuration failure says nothing about acceptance.
        return fail("network", "The network has not confirmed this device's setup yet.", "setup_pending");
      }
    },
  };
};
