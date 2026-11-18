// A test wallet in the page, shaped as an extension (window.injectedWeb3["polkadot-js"]): the page
// sees the accounts' addresses only, and every signature is made here, in Node, with the
// development keys. Extrinsics are signed against the chain's own registry, raw messages wrapped in
// <Bytes></Bytes> as an extension does (API guide 2).
import type { BrowserContext } from "@playwright/test";
import type { KeyringPair } from "@polkadot/keyring/types";
import type { SignerPayloadJSON } from "@polkadot/types/types";
import { hexToU8a, u8aToHex, u8aWrapBytes } from "@polkadot/util";
import { decodeAddress } from "@polkadot/util-crypto";

import { chain, pairOf } from "./chain";
import { ACCOUNTS, type Role } from "./env";

type Request = { kind: "payload"; address: string; payload: SignerPayloadJSON } | { kind: "raw"; address: string; data: string };
export type Wallet = {
  pairs: Record<Role, KeyringPair>;
  /** Refuses the next n signature requests, as a user who presses Cancel. */
  decline: (n?: number) => void;
  signed: { kind: Request["kind"]; address: string; at: number }[];
};

const signPayload = async (pair: KeyringPair, payload: SignerPayloadJSON): Promise<string> => {
  const { registry } = await chain();
  registry.setSignedExtensions(payload.signedExtensions);
  return registry.createType("ExtrinsicPayload", payload, { version: payload.version }).sign(pair).signature;
};

export const installWallet = async (context: BrowserContext, roles: Role[]): Promise<Wallet> => {
  const pairs = Object.fromEntries(roles.map((r) => [r, pairOf(ACCOUNTS[r])])) as Record<Role, KeyringPair>;
  const byKey = new Map(Object.values(pairs).map((p) => [u8aToHex(p.publicKey), p]));
  const state = { declines: 0, signed: [] as Wallet["signed"] };
  await context.exposeBinding("__e2eSign", async (_source, req: Request) => {
    const pair = byKey.get(u8aToHex(decodeAddress(req.address)));
    if (!pair) throw new Error(`the test wallet holds no key for ${req.address}`);
    state.signed.push({ kind: req.kind, address: pair.address, at: Date.now() });
    if (state.declines > 0) { state.declines -= 1; throw new Error("Cancelled"); }
    return req.kind === "raw" ? u8aToHex(pair.sign(u8aWrapBytes(hexToU8a(req.data)))) : signPayload(pair, req.payload);
  });
  const accounts = roles.map((r) => ({ address: pairs[r].address, name: `e2e ${ACCOUNTS[r].slice(2)}`, type: "sr25519" }));
  await context.addInitScript((list) => {
    let id = 0;
    const sign = (req: unknown) =>
      (window as unknown as { __e2eSign: (r: unknown) => Promise<string> }).__e2eSign(req).then((signature) => ({ id: ++id, signature }));
    const extension = {
      accounts: {
        get: async () => list,
        subscribe: (cb: (a: typeof list) => void) => { setTimeout(() => cb(list), 0); return () => undefined; },
      },
      signer: {
        signPayload: (payload: { address: string }) => sign({ kind: "payload", address: payload.address, payload }),
        signRaw: (raw: { address: string; data: string }) => sign({ kind: "raw", address: raw.address, data: raw.data }),
      },
      metadata: { get: async () => [], provide: async () => true },
    };
    const w = window as unknown as { injectedWeb3?: Record<string, unknown> };
    w.injectedWeb3 = { ...(w.injectedWeb3 ?? {}), "polkadot-js": { version: "e2e", enable: async () => extension } };
  }, accounts);
  return { pairs, decline: (n = 1) => { state.declines = n; }, signed: state.signed };
};

// A trading key this browser holds already, as the app's keyring stores one (ui-keyring's
// "account:<public key>" entry, unencrypted, so it opens with the empty password).
export const holdTradingKey = async (context: BrowserContext, uri: string, origin: string) => {
  const pair = pairOf(uri);
  const entry = { key: `account:${u8aToHex(pair.publicKey)}`, json: { ...pair.toJson(""), meta: { name: "Trading account", whenCreated: Date.now() } } };
  await context.addInitScript(({ entry, origin }) => {
    if (location.origin !== origin) return;
    try { if (!localStorage.getItem(entry.key)) localStorage.setItem(entry.key, JSON.stringify(entry.json)); } catch { /* No storage here. */ }
  }, { entry, origin });
  return pair;
};

