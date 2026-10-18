// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import { hexToU8a } from "@polkadot/util";
import { blake2AsU8a, cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DOMAIN, encodeBulkCancel, encodeOrder, signingMessage, toBinding } from "./codec";
import { VenueError } from "./errors";
import { keyFromPair, signBulkCancel, signCancel, signOrder, signSession, signWithdraw, type VenueKey } from "./signer";

const G = `0x${"5a".repeat(32)}`;
const FIXTURE = toBinding(G, 0);
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const BOB_PROXY = "5C7whn5ZMJjkA74e51jMLK99RbqCo4BFKpLse5zgcU8zry3a";

// A key that answers with a recorded signature, so a body can be compared with api.md whole.
const replay = (address: string, signature: string): VenueKey => ({ address, sign: () => hexToU8a(signature) });

let keyring: Keyring;
beforeAll(async () => {
  await cryptoWaitReady();
  keyring = new Keyring({ type: "sr25519", ss58Format: 42 });
});

describe("bodies are api.md's, field for field and in the gateway's order", () => {
  it("§5.1 POST /orders", async () => {
    const signature =
      "0xa24dd62000fcf27d0323694fc288527175f5ed1b9b38a4b3db25804b45e941011a9d32b11260c83b04542f4b3046d15c3489caf5ec57e5540839d7bcc19ae383";
    const body = await signOrder(FIXTURE, replay(BOB_PROXY, signature), {
      main: BOB,
      proxy: BOB_PROXY,
      market: "native_local:7",
      side: "buy",
      order_type: { type: "limit", price: 1000n, qty: "5000000000", tif: "gtc" },
      nonce: 7,
    });
    expect(JSON.stringify(body)).toBe(
      JSON.stringify({
        main: BOB,
        proxy: BOB_PROXY,
        market: "native_local:7",
        side: "buy",
        order_type: { type: "limit", price: "1000", qty: "5000000000", tif: "gtc", post_only: false },
        client_id: "0x00000000000000000000000000000000",
        nonce: 7,
        expires_at_ms: null,
        signature,
      })
    );
  });

  it("§5.2 DELETE /orders/{id}: the id stays beside the body, for the path", async () => {
    const signature =
      "0x2a3dc88f93eb20c0834e13e0abba94db34cd5caa1de812e6bc9e4ccde6d2d95a9a731dbf8a4dabdf05eb91a8c4faf05c1e20152dfeaedeeb456af4eee4a55786";
    const signed = await signCancel(FIXTURE, replay(BOB_PROXY, signature), { main: BOB, proxy: BOB_PROXY, order_id: 42, nonce: 8 });
    expect(signed.order_id).toBe(42);
    expect(JSON.stringify(signed.body)).toBe(JSON.stringify({ main: BOB, proxy: BOB_PROXY, nonce: 8, signature }));
  });

  it("§5.3 POST /withdrawals", async () => {
    const signature =
      "0x56e38448a2cabf3a9c5be5f93ea2862790799378e501f7616a33bc1796646176d2003a676f11f1c7aadb2b63958249e73445eee9299a22f53a68c5fef2255587";
    const body = await signWithdraw(FIXTURE, replay(BOB, signature), { main: BOB, asset: "native", amount: 1_000_000_000n, nonce: 9 });
    expect(JSON.stringify(body)).toBe(JSON.stringify({ main: BOB, asset: "native", amount: "1000000000", nonce: 9, signature }));
  });

  it("§5.2a DELETE /orders: market present for one market, absent for every market", async () => {
    const key = keyFromPair(keyring.addFromUri("//Bob//proxy"));
    const one = await signBulkCancel(FIXTURE, key, { main: BOB, proxy: BOB_PROXY, market: "native_local:7", nonce: 10 });
    const every = await signBulkCancel(FIXTURE, key, { main: BOB, proxy: BOB_PROXY, nonce: 11 });
    expect(Object.keys(one)).toEqual(["main", "proxy", "market", "nonce", "signature"]);
    expect(Object.keys(every)).toEqual(["main", "proxy", "nonce", "signature"]);
  });

  it("a market order carries a quantity and nothing else", async () => {
    const key = keyFromPair(keyring.addFromUri("//Bob//proxy"));
    const body = await signOrder(FIXTURE, key, {
      main: BOB,
      proxy: BOB_PROXY,
      market: "native_local:7",
      side: "sell",
      order_type: { type: "market", qty: "2000000000" },
      nonce: 12,
    });
    expect(body.order_type).toEqual({ type: "market", qty: "2000000000" });
  });
});

describe("signatures verify over the message the gateway rebuilds", () => {
  it("signs an order with the proxy's keyring pair", async () => {
    const proxy = keyring.addFromUri("//Alice//proxy");
    const request = {
      main: keyring.addFromUri("//Alice").address,
      proxy: proxy.address,
      market: "local:1_local:2",
      side: "buy" as const,
      order_type: { type: "limit" as const, price: "7", qty: "3000", tif: "ioc" as const, post_only: true },
      client_id: `0x${"ab".repeat(16)}`,
      nonce: 3,
      expires_at_ms: 1_800_000_000_000,
    };
    const body = await signOrder(FIXTURE, keyFromPair(proxy), request);
    expect(sr25519Verify(signingMessage(DOMAIN.order, FIXTURE, encodeOrder(request)), body.signature, proxy.publicKey)).toBe(true);
    expect(sr25519Verify(signingMessage(DOMAIN.order, toBinding(G, 1), encodeOrder(request)), body.signature, proxy.publicKey)).toBe(false);
  });

  it("signs a bulk cancel under its own domain, venue-bulk-cancel, never a single cancel's (api.md §5.2a)", async () => {
    const proxy = keyring.addFromUri("//Bob//proxy");
    const request = { main: BOB, proxy: BOB_PROXY, market: "native_local:7", nonce: 10 };
    const body = await signBulkCancel(FIXTURE, keyFromPair(proxy), request);
    const under = (domain: string) =>
      blake2AsU8a(new Uint8Array([...Buffer.from(domain), ...hexToU8a(G), 0, 0, 0, 0, ...encodeBulkCancel(request)]), 256);
    expect(sr25519Verify(under("venue-bulk-cancel"), body.signature, proxy.publicKey)).toBe(true);
    expect(sr25519Verify(under("venue-cancel"), body.signature, proxy.publicKey)).toBe(false);
  });

  it("signs a session over venue-session, the genesis, the venue and the challenge's raw bytes", async () => {
    const proxy = keyring.addFromUri("//Bob//proxy");
    const challenge = `0x${"07".repeat(32)}`;
    const body = await signSession(FIXTURE, keyFromPair(proxy), challenge);
    const preimage = new Uint8Array([...Buffer.from("venue-session"), ...hexToU8a(G), 0, 0, 0, 0, ...hexToU8a(challenge)]);
    expect(body.proxy).toBe(BOB_PROXY);
    expect(body.challenge).toBe(challenge);
    expect(sr25519Verify(blake2AsU8a(preimage, 256), body.signature, proxy.publicKey)).toBe(true);
    await expect(signSession(FIXTURE, keyFromPair(proxy), "0x07")).rejects.toBeInstanceOf(VenueError);
  });
});

describe("refusals before anything is signed", () => {
  it("an order offered to the main account's key, or a withdrawal to the proxy's", async () => {
    const sign = vi.fn(() => new Uint8Array(64));
    const order = signOrder(FIXTURE, { address: BOB, sign }, {
      main: BOB,
      proxy: BOB_PROXY,
      market: "native_local:7",
      side: "buy",
      order_type: { type: "market", qty: "1" },
      nonce: 1,
    });
    await expect(order).rejects.toMatchObject({ kind: "invalid" });
    const withdrawal = signWithdraw(FIXTURE, { address: BOB_PROXY, sign }, { main: BOB, asset: "native", amount: "1", nonce: 2 });
    await expect(withdrawal).rejects.toMatchObject({ kind: "invalid" });
    expect(sign).not.toHaveBeenCalled();
  });

  it("a key whose signature is not 64 bytes", async () => {
    const short = { address: BOB_PROXY, sign: () => new Uint8Array(65) };
    await expect(signCancel(FIXTURE, short, { main: BOB, proxy: BOB_PROXY, order_id: 1, nonce: 1 })).rejects.toMatchObject({
      kind: "invalid",
    });
  });

  it("a keyring pair of a type the gateway does not verify", () => {
    const ed = new Keyring({ type: "ed25519" }).addFromUri("//Bob");
    expect(() => keyFromPair(ed)).toThrow(VenueError);
    expect(() => keyFromPair(keyring.addFromUri("//Bob"))).not.toThrow();
  });

  it("a malformed request, with the field named", async () => {
    const sign = vi.fn(() => new Uint8Array(64));
    const order = signOrder(FIXTURE, { address: BOB_PROXY, sign }, {
      main: BOB,
      proxy: BOB_PROXY,
      market: "native_local:7",
      side: "buy",
      order_type: { type: "limit", price: "01000", qty: "1", tif: "gtc" },
      nonce: 1,
    });
    await expect(order).rejects.toThrow(/price/);
    expect(sign).not.toHaveBeenCalled();
  });
});
