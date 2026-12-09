// The chain from the harness's side: one connection, funding from the development funder, and the
// scripted onboarding (register, add a trading key, deposit) the API guide's section 4.10 lists.
import { ApiPromise, WsProvider } from "@polkadot/api";
import type { SubmittableExtrinsic } from "@polkadot/api/types";
import { Keyring } from "@polkadot/keyring";
import type { KeyringPair } from "@polkadot/keyring/types";
import { cryptoWaitReady } from "@polkadot/util-crypto";

import { verifiedChain } from "../scripts/verifiedChain";
import { ENV } from "./env";

let shared: Promise<ApiPromise> | null = null;
export const chain = (): Promise<ApiPromise> =>
  shared ??= cryptoWaitReady()
    .then(() => ApiPromise.create({ provider: new WsProvider(ENV.rpc), noInitWarn: true, throwOnConnect: true }))
    .then(api => verifiedChain(api, ENV.genesis, { pallet: ENV.pallet, venueId: ENV.venueId }, process.env.E2E_RUNTIME_SPEC));
export const closeChain = async () => { if (shared) await (await shared).disconnect(); shared = null; };

export const pairOf = (uri: string): KeyringPair => new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri(uri);
const pallet = () => ENV.pallet.charAt(0).toLowerCase() + ENV.pallet.slice(1);
const venueTx = (api: ApiPromise) => (api.tx as unknown as Record<string, Record<string, (...a: unknown[]) => SubmittableExtrinsic<"promise">>>)[pallet()];
const venueQuery = (api: ApiPromise) => (api.query as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<{ toJSON(): unknown }>>>)[pallet()];

// Sign, send, and settle at finality; a dispatch error rejects with the pallet's name for it.
export const submit = (api: ApiPromise, tx: SubmittableExtrinsic<"promise">, signer: KeyringPair): Promise<string[]> =>
  new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    const end = (settle: () => void) => { stop?.(); settle(); };
    tx.signAndSend(signer, { nonce: -1 }, ({ status, dispatchError, events }) => {
      if (dispatchError) {
        const why = dispatchError.isModule ? api.registry.findMetaError(dispatchError.asModule) : null;
        return end(() => reject(new Error(why ? `${why.section}.${why.name}` : dispatchError.toString())));
      }
      if (status.isInvalid || status.isDropped || status.isUsurped) return end(() => reject(new Error(`extrinsic ${status.type}`)));
      if (status.isFinalized) end(() => resolve(events.map(({ event }) => `${event.section}.${event.method}`)));
    }).then((u) => { stop = u; }, reject);
  });

export type Holdings = { native: bigint; quote: bigint; nonce: number };
export const holdings = async (api: ApiPromise, who: string): Promise<Holdings> => {
  const account = (await api.query.system.account(who)) as unknown as { nonce: { toNumber(): number }; data: { free: { toString(): string } } };
  const asset = (await api.query.assets.account(ENV.quoteAsset, who)).toJSON() as { balance: string | number } | null;
  return { native: BigInt(account.data.free.toString()), quote: asset ? BigInt(asset.balance) : 0n, nonce: account.nonce.toNumber() };
};

// Tops an account up to the targets from the funder, as the testnet kit's fund.sh does.
export const fund = async (api: ApiPromise, to: string, target: { native: bigint; quote: bigint }, log: (s: string) => void) => {
  const funder = pairOf(ENV.funder);
  const now = await holdings(api, to);
  if (now.native < target.native) {
    await submit(api, api.tx.balances.transferKeepAlive(to, target.native - now.native), funder);
    log(`funded ${to} native to ${target.native}`);
  }
  if (now.quote < target.quote) {
    await submit(api, api.tx.assets.transferKeepAlive(ENV.quoteAsset, to, target.quote - now.quote), funder);
    log(`funded ${to} asset ${ENV.quoteAsset} to ${target.quote}`);
  }
};

export const registered = async (api: ApiPromise, main: string) => (await venueQuery(api).accounts(main)).toJSON() !== null;
export const keyOwner = async (api: ApiPromise, key: string) =>
  ((await venueQuery(api).proxyOwner(key)).toJSON() as { main: string } | null)?.main ?? null;

// Idempotent: register unless registered, add the unscoped key unless added, then each deposit.
export const onboard = async (api: ApiPromise, main: KeyringPair, key: string, deposits: { asset: "native" | "quote"; amount: bigint }[], log: (s: string) => void) => {
  if (!(await registered(api, main.address))) {
    await submit(api, venueTx(api).register(), main);
    log(`registered ${main.address}`);
  }
  if ((await keyOwner(api, key)) === null) {
    await submit(api, venueTx(api).addProxy(key, null), main);
    log(`added the key ${key}`);
  }
  for (const d of deposits) {
    const asset = d.asset === "native" ? { Native: null } : { Local: ENV.quoteAsset };
    await submit(api, venueTx(api).deposit(asset, d.amount.toString()), main);
    log(`deposited ${d.amount} of ${d.asset}`);
  }
};
