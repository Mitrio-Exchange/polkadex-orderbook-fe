// Signed bodies for the four writes and the session, as the gateway rebuilds and checks them
// (api.md §4, §5): the fields in the order of gateway/api.rs, the signature over signingMessage.
// And the authorisation of a sponsored registration, which the pallet checks (ruling 77).
import type { Signer } from "@polkadot/types/types";
import { hexToU8a, isHex, u8aToHex } from "@polkadot/util";

import { signRawOrThrow } from "@orderbook/core/helpers/rawSigningPayload";

import {
  DOMAIN,
  amount,
  clientId,
  encodeBulkCancel,
  encodeCancel,
  encodeOrder,
  encodeRegistration,
  encodeWithdraw,
  sameAccount,
  signingMessage,
  ss58,
  type Binding,
  type BulkCancelInput,
  type CancelInput,
  type OrderInput,
  type OrderTypeInput,
  type RegisterInput,
  type ScopeInput,
  type Side,
  type Tif,
  type WithdrawInput,
} from "./codec";
import { VenueError } from "./errors";

// A key that signs a 32-byte message with sr25519; a keyring pair or a wallet behind an adapter.
export type VenueKey = {
  address: string;
  sign: (message: Uint8Array) => Uint8Array | Promise<Uint8Array>;
};

export type OrderTypeBody =
  | { type: "limit"; price: string; qty: string; tif: Tif; post_only: boolean }
  | { type: "market"; qty: string };

export type OrderBody = {
  main: string;
  proxy: string;
  market: string;
  side: Side;
  order_type: OrderTypeBody;
  client_id: string;
  nonce: number;
  expires_at_ms: number | null;
  signature: string;
};
export type CancelBody = { main: string; proxy: string; nonce: number; signature: string };
export type SignedCancel = { order_id: number; body: CancelBody };
export type BulkCancelBody = {
  main: string;
  proxy: string;
  market?: string;
  nonce: number;
  signature: string;
};
export type WithdrawBody = { main: string; asset: string; amount: string; nonce: number; signature: string };
export type SessionBody = { proxy: string; challenge: string; signature: string };
// Ruling 77: what POST /v1/sponsor/register takes; a null scope is an unscoped key.
export type ScopeBody = {
  markets: string[];
  max_order_notional: string | null;
  daily_notional: string | null;
  expires_at: number | null;
};
export type RegisterBody = { main: string; proxy: string; scope: ScopeBody | null; expires_at: number; signature: string };

const invalid = (message: string): never => {
  throw new VenueError({ kind: "invalid", message });
};

// api.md §5: the gateway verifies sr25519 only, so another key type is refused before it signs.
export const keyFromPair = (pair: {
  address: string;
  type: string;
  sign: (message: Uint8Array) => Uint8Array;
}): VenueKey =>
  pair.type === "sr25519"
    ? { address: pair.address, sign: (message) => pair.sign(message) }
    : invalid(`the gateway verifies sr25519 signatures, and this key is ${pair.type}`);

// api.md §5.3, pallet spec §18.14 rulings 66 and 77: the funding wallet as a main account's key. An
// extension signs raw bytes only wrapped, <Bytes> ++ message ++ </Bytes>, the form the gateway and
// the pallet take from a main account; the app's one raw-signing helper sends them as bytes.
export const walletKey = (address: string, signer: Signer | undefined): VenueKey => ({
  address,
  sign: async (message) => hexToU8a((await signRawOrThrow(signer, address, u8aToHex(message))).signature),
});

// api.md §5: an order and a cancel are signed by the proxy, a withdrawal by the main account.
const sign = async (
  key: VenueKey,
  signer: string,
  role: string,
  domain: string,
  binding: Binding,
  payload: Uint8Array
): Promise<string> => {
  if (!sameAccount(key.address, signer)) {
    invalid(`this request is signed by its ${role}, and this key is another account`);
  }
  const signature = await key.sign(signingMessage(domain, binding, payload));
  return signature.length === 64
    ? u8aToHex(signature)
    : invalid(`an sr25519 signature is 64 bytes, and this key returned ${signature.length}`);
};

const orderTypeBody = (t: OrderTypeInput): OrderTypeBody =>
  t.type === "limit"
    ? {
        type: "limit",
        price: amount(t.price, "price").toString(),
        qty: amount(t.qty, "qty").toString(),
        tif: t.tif,
        post_only: t.post_only === true,
      }
    : { type: "market", qty: amount(t.qty, "qty").toString() };

// api.md §5.1, POST /orders.
export const signOrder = async (binding: Binding, proxy: VenueKey, r: OrderInput): Promise<OrderBody> => {
  const payload = encodeOrder(r);
  return {
    main: ss58(r.main),
    proxy: ss58(r.proxy),
    market: r.market,
    side: r.side,
    order_type: orderTypeBody(r.order_type),
    client_id: u8aToHex(clientId(r.client_id)),
    nonce: r.nonce,
    expires_at_ms: r.expires_at_ms ?? null,
    signature: await sign(proxy, r.proxy, "proxy", DOMAIN.order, binding, payload),
  };
};

// api.md §5.2, DELETE /orders/{id}: the id travels in the path and is part of what is signed.
export const signCancel = async (
  binding: Binding,
  proxy: VenueKey,
  r: CancelInput
): Promise<SignedCancel> => {
  const payload = encodeCancel(r);
  const signature = await sign(proxy, r.proxy, "proxy", DOMAIN.cancel, binding, payload);
  const body = { main: ss58(r.main), proxy: ss58(r.proxy), nonce: r.nonce, signature };
  return { order_id: r.order_id, body };
};

// api.md §5.2a, DELETE /orders: with no market the body leaves the field out, meaning every market.
export const signBulkCancel = async (
  binding: Binding,
  proxy: VenueKey,
  r: BulkCancelInput
): Promise<BulkCancelBody> => {
  const payload = encodeBulkCancel(r);
  const signature = await sign(proxy, r.proxy, "proxy", DOMAIN.bulkCancel, binding, payload);
  const market = r.market ? { market: r.market } : {};
  return { main: ss58(r.main), proxy: ss58(r.proxy), ...market, nonce: r.nonce, signature };
};

// api.md §5.3, POST /withdrawals: the main account signs, so no proxy can move funds off the venue.
export const signWithdraw = async (
  binding: Binding,
  main: VenueKey,
  r: WithdrawInput
): Promise<WithdrawBody> => {
  const payload = encodeWithdraw(r);
  const signature = await sign(main, r.main, "main account", DOMAIN.withdraw, binding, payload);
  const value = amount(r.amount, "amount").toString();
  return { main: ss58(r.main), asset: r.asset, amount: value, nonce: r.nonce, signature };
};

// api.md §4, POST /auth/session: the proxy signs the challenge's 32 raw bytes, not their hex.
export const signSession = async (
  binding: Binding,
  proxy: VenueKey,
  challenge: string
): Promise<SessionBody> => {
  if (!isHex(challenge, 256)) invalid(`the challenge is not 32 bytes of 0x hex: ${challenge}`);
  const signature = await sign(proxy, proxy.address, "proxy", DOMAIN.session, binding, hexToU8a(challenge));
  return { proxy: ss58(proxy.address), challenge, signature };
};

const limit = (n: bigint | string | null | undefined, field: string): string | null =>
  n === null || n === undefined ? null : amount(n, field).toString();

// The contract's JSON form of the scope encodeRegistration signs: amounts as decimal strings.
const scopeBody = (s: ScopeInput): ScopeBody => ({
  markets: [...s.markets],
  max_order_notional: limit(s.max_order_notional, "max_order_notional"),
  daily_notional: limit(s.daily_notional, "daily_notional"),
  expires_at: s.expires_at ?? null,
});

// Pallet spec §18.14 ruling 77: main authorises the sponsor, from its wallet (walletKey); the pallet
// checks the signature, bare or wrapped, when the sponsor submits register_sponsored.
export const signRegistration = async (
  binding: Binding,
  main: VenueKey,
  r: RegisterInput
): Promise<RegisterBody> => {
  const payload = encodeRegistration(r);
  const scope = r.scope ? scopeBody(r.scope) : null;
  const signature = await sign(main, r.main, "main account", DOMAIN.register, binding, payload);
  return { main: ss58(r.main), proxy: ss58(r.proxy), scope, expires_at: r.expires_at, signature };
};
