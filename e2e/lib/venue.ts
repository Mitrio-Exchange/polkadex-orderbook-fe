// The gateway read from the harness's side, to check what a screen shows against the venue's own
// answer: a session for a trading key the harness holds (API guide 4.3), then account reads.
import type { KeyringPair } from "@polkadot/keyring/types";
import { hexToU8a, stringToU8a, u8aConcat, u8aToHex } from "@polkadot/util";
import { blake2AsU8a } from "@polkadot/util-crypto";

import { ENV } from "./env";

const url = (path: string) => `${ENV.gateway.replace(/\/+$/, "")}/v1${path}`;
const json = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const reply = await fetch(url(path), { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const body = await reply.json().catch(() => null);
  if (!reply.ok) throw new Error(`${init?.method ?? "GET"} ${path}: ${reply.status} ${JSON.stringify(body)}`);
  return body as T;
};

// blake2_256("venue-session" ++ genesis ++ venue_id as u32 LE ++ challenge), signed bare.
export const sessionMessage = (challenge: string): Uint8Array => {
  const id = new Uint8Array(4);
  new DataView(id.buffer).setUint32(0, ENV.venueId, true);
  return blake2AsU8a(u8aConcat(stringToU8a("venue-session"), hexToU8a(ENV.genesis), id, hexToU8a(challenge)), 256);
};

export const openSession = async (key: KeyringPair): Promise<{ token: string; main: string }> => {
  const { challenge } = await json<{ challenge: string }>("/auth/challenge", { method: "POST", body: JSON.stringify({ proxy: key.address }) });
  const signature = u8aToHex(key.sign(sessionMessage(challenge)));
  return json("/auth/session", { method: "POST", body: JSON.stringify({ proxy: key.address, challenge, signature }) });
};

export type Balances = Record<string, { free: bigint; reserved: bigint }>;
const authed = (token: string) => ({ headers: { authorization: `Bearer ${token}` } });
export const balances = async (token: string): Promise<Balances> => {
  const { balances } = await json<{ balances: { asset: string; free: string; reserved: string }[] }>("/balances", authed(token));
  return Object.fromEntries(balances.map((b) => [b.asset, { free: BigInt(b.free), reserved: BigInt(b.reserved) }]));
};
export type Resting = { order_id: number; side: string; price: string; remaining_lots: string; expires_at_ms: number | null };
export const orders = (token: string) =>
  json<{ nonce: number; withdrawal_nonce: number; orders: Resting[]; history: { order_id: number; outcome: string }[] }>("/orders?limit=500", authed(token));
export const health = () => json<{ order_entry_open: boolean; last_ingress_nonce: number }>("/healthz");
export const book = () => json<{ bids: { price: string; lots: string }[]; asks: { price: string; lots: string }[] }>(`/markets/${ENV.market}/book?depth=20`);
