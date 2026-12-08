// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import type { KeyringPair } from "@polkadot/keyring/types";
import type { Signer } from "@polkadot/types/types";
import { hexToU8a, stringToU8a, u8aToHex, u8aWrapBytes } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DOMAIN, accountBytes, encodeRegistration, signingMessage, toBinding, type ScopeInput } from "./codec";
import { VenueError, type VenueErrorKind } from "./errors";
import V from "./fixtures/registration-vectors.json";
import { createVenueRest } from "./rest";
import { keyFromPair, signRegistration, walletKey } from "./signer";
import { SPONSOR_MISSING, SPONSOR_OFF, SPONSOR_REFUSALS, registerWithSponsor } from "./sponsor";

// The API guide's worked example (section 4.12): the fixture's chain, venue 0, //Bob authorising
// the unscoped key //Bob//proxy until block 1,000.
const FIXTURE = toBinding(`0x${"5a".repeat(32)}`, 0);
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const BOB_PROXY = "5C7whn5ZMJjkA74e51jMLK99RbqCo4BFKpLse5zgcU8zry3a";
const REQUEST = { main: BOB, proxy: BOB_PROXY, expires_at: 1000 };
const MESSAGE = "0x4862c01c4e7153994629f203d07d4caeb03bc4e11f12f924365b4ccc2faa32b9";
const BASE = "http://127.0.0.1:8081";

let bob: KeyringPair;
beforeAll(async () => {
  await cryptoWaitReady();
  bob = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri("//Bob");
});

// A wallet extension as it signs raw bytes: always wrapped in <Bytes></Bytes>.
const extension = () => {
  const seen: unknown[] = [];
  const signer: Signer = {
    signRaw: async (payload) => {
      seen.push(payload);
      return { id: 1, signature: u8aToHex(bob.sign(u8aWrapBytes(hexToU8a(payload.data)))) };
    },
  };
  return { signer, seen };
};

describe("the authorisation main signs (pallet spec §18.14 ruling 77)", () => {
  it("is the guide's worked example, byte for byte", () => {
    const scale = encodeRegistration(REQUEST);
    expect(u8aToHex(scale)).toBe(`${u8aToHex(accountBytes(BOB_PROXY))}00e803000000000000`);
    expect(u8aToHex(stringToU8a(DOMAIN.register))).toBe("0x76656e75652d7265676973746572");
    expect(u8aToHex(signingMessage(DOMAIN.register, FIXTURE, scale))).toBe(MESSAGE);
  });

  it("binds the chain, the venue, the key and the expiry", () => {
    const scale = encodeRegistration(REQUEST);
    for (const other of [
      signingMessage(DOMAIN.register, toBinding(`0x${"5a".repeat(32)}`, 1), scale),
      signingMessage(DOMAIN.register, toBinding(`0x${"5b".repeat(32)}`, 0), scale),
      signingMessage(DOMAIN.register, FIXTURE, encodeRegistration({ ...REQUEST, expires_at: 1001 })),
      signingMessage(DOMAIN.register, FIXTURE, encodeRegistration({ ...REQUEST, proxy: BOB })),
      signingMessage(DOMAIN.register, FIXTURE, encodeRegistration({ ...REQUEST, scope: { markets: [] } })),
      signingMessage(DOMAIN.withdraw, FIXTURE, scale),
    ]) {
      expect(u8aToHex(other)).not.toBe(MESSAGE);
    }
    expect(() => encodeRegistration({ ...REQUEST, expires_at: -1 })).toThrow(VenueError);
  });

  it("is signed by the wallet in its wrapped form, as bytes, and verifies as the pallet checks it", async () => {
    const { signer, seen } = extension();
    const body = await signRegistration(FIXTURE, walletKey(BOB, signer), REQUEST);
    expect(seen).toEqual([{ address: BOB, data: MESSAGE, type: "bytes" }]);
    expect(Object.keys(body)).toEqual(["main", "proxy", "scope", "expires_at", "signature"]);
    expect(body).toMatchObject({ main: BOB, proxy: BOB_PROXY, scope: null, expires_at: 1000 });
    // The pallet's signed_by takes the signature over the message, then over it wrapped (ruling 66).
    const wrapped = u8aWrapBytes(hexToU8a(MESSAGE));
    expect(u8aToHex(wrapped)).toBe(`0x3c42797465733e${MESSAGE.slice(2)}3c2f42797465733e`);
    expect(sr25519Verify(wrapped, body.signature, bob.publicKey)).toBe(true);
    expect(sr25519Verify(hexToU8a(MESSAGE), body.signature, bob.publicKey)).toBe(false);
  });

  it("is refused before anything is signed when the key is not main's", async () => {
    const { signer, seen } = extension();
    await expect(signRegistration(FIXTURE, walletKey(BOB_PROXY, signer), REQUEST)).rejects.toThrow(/main account/);
    expect(seen).toEqual([]);
  });
});

/*
 * fixtures/registration-vectors.json: the settlement pallet's own registration_message, run in the
 * venue repository's dev runtime on the fixture's chain (fixtures/README.md), for an unscoped key and
 * three scopes. A scope is the pallet's ProxyScope, and the body carries it in the contract's form.
 */
describe("the key's limits in the authorisation (ruling 77, ProxyScope)", () => {
  const request = (v: (typeof V.vectors)[number]) => ({ main: BOB, proxy: v.proxy, scope: v.scope, expires_at: v.expires_at });

  it("starts from the guide's worked example, on the fixture's chain and venue", () => {
    expect([V.genesis_hash, V.venue_id]).toEqual([`0x${"5a".repeat(32)}`, 0]);
    expect(V.vectors[0]).toMatchObject({ proxy: BOB_PROXY, scope: null, expires_at: 1000, message: MESSAGE });
    expect(u8aToHex(encodeRegistration({ ...REQUEST, scope: null }))).toBe(V.vectors[0].scale);
  });

  it.each(V.vectors)("$name: the pallet's bytes and message, byte for byte", (v) => {
    const scale = encodeRegistration(request(v));
    expect(u8aToHex(scale)).toBe(v.scale);
    expect(u8aToHex(signingMessage(DOMAIN.register, toBinding(V.genesis_hash, V.venue_id), scale))).toBe(v.message);
  });

  it("sends each scope in the body as the contract's JSON form, under the wallet's signature of it", async () => {
    for (const v of V.vectors) {
      const { signer, seen } = extension();
      const body = await signRegistration(FIXTURE, walletKey(BOB, signer), request(v));
      expect(seen).toEqual([{ address: BOB, data: v.message, type: "bytes" }]);
      expect(body.scope).toEqual(v.scope);
      expect(Object.keys(body.scope ?? {})).toEqual(Object.keys(v.scope ?? {}));
      expect(sr25519Verify(u8aWrapBytes(hexToU8a(v.message)), body.signature, bob.publicKey)).toBe(true);
    }
  });

  it("takes amounts as bigints or decimal strings, and a limit left out as none", async () => {
    const [, full, open] = V.vectors;
    expect([full.scope, open.scope]).toEqual([
      { markets: ["native_local:7"], max_order_notional: "1000000000", daily_notional: "10000000000", expires_at: 100800 },
      { markets: [], max_order_notional: null, daily_notional: null, expires_at: null },
    ]);
    const bigints = { markets: ["native_local:7"], max_order_notional: 1_000_000_000n, daily_notional: 10_000_000_000n, expires_at: 100_800 };
    expect(u8aToHex(encodeRegistration({ ...REQUEST, scope: bigints }))).toBe(full.scale);
    expect((await signRegistration(FIXTURE, keyFromPair(bob), { ...REQUEST, scope: bigints })).scope).toEqual(full.scope);
    expect(u8aToHex(encodeRegistration({ ...REQUEST, scope: { markets: [] } }))).toBe(open.scale);
    expect((await signRegistration(FIXTURE, keyFromPair(bob), { ...REQUEST, scope: { markets: [] } })).scope).toEqual(open.scope);
  });

  it("refuses a scope it cannot encode, before anything is signed", async () => {
    const scopes: ScopeInput[] = [
      { markets: ["native-local:7"] },
      { markets: ["local:07_native"] },
      { markets: ["native_local:7_native"] },
      { markets: ["native_local:7"], max_order_notional: "-1" },
      { markets: [], daily_notional: "1.5" },
      { markets: [], daily_notional: (1n << 128n).toString() },
      { markets: [], expires_at: -1 },
      { markets: [], expires_at: 1.5 },
    ];
    for (const scope of scopes) {
      expect(() => encodeRegistration({ ...REQUEST, scope })).toThrow(VenueError);
      const { signer, seen } = extension();
      await expect(signRegistration(FIXTURE, walletKey(BOB, signer), { ...REQUEST, scope })).rejects.toMatchObject({ kind: "invalid" });
      expect(seen).toEqual([]);
    }
  });
});

const gateway = (status: number, body: unknown) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  fetch.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { fetch, rest: {...createVenueRest({ baseUrl: BASE, fetch }), challenge: vi.fn(async () => ({
    challenge: "0x" + "07".repeat(32), expires_at_ms: 9e12, chain_genesis_hash: u8aToHex(FIXTURE.genesisHash), venue_id: FIXTURE.venueId,
  }))} };
};

describe("registerWithSponsor, behind VENUE_SPONSORED_REGISTRATION", () => {
  it("sends nothing and signs nothing while the setting is off, which is the default", async () => {
    const { fetch, rest } = gateway(200, {});
    const sign = vi.fn();
    for (const enabled of [undefined, false]) {
      const refused = registerWithSponsor({ rest, binding: FIXTURE, enabled }, { address: BOB, sign }, REQUEST);
      await expect(refused).rejects.toMatchObject({ kind: "config", message: SPONSOR_OFF });
    }
    expect(sign).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a sponsor on another genesis before asking the funding wallet to sign", async () => {
    const { fetch, rest } = gateway(200, {});
    rest.challenge.mockResolvedValueOnce({challenge: "0x" + "07".repeat(32), expires_at_ms: 9e12, chain_genesis_hash: "0x" + "55".repeat(32), venue_id: 0});
    const { signer, seen } = extension();
    await expect(registerWithSponsor({rest, binding: FIXTURE, enabled: true}, walletKey(BOB, signer), REQUEST)).rejects.toMatchObject({kind: "config"});
    expect(seen).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts {main, proxy, scope, expires_at, signature} to POST /v1/sponsor/register", async () => {
    const { fetch, rest } = gateway(200, { submitted: true });
    const { signer } = extension();
    const reply = await registerWithSponsor({ rest, binding: FIXTURE, enabled: true }, walletKey(BOB, signer), REQUEST);
    expect(reply).toEqual({ submitted: true });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect([url, init.method]).toEqual([`${BASE}/v1/sponsor/register`, "POST"]);
    const body = JSON.parse(String(init.body));
    expect(Object.keys(body)).toEqual(["main", "proxy", "scope", "expires_at", "signature"]);
    expect(sr25519Verify(u8aWrapBytes(hexToU8a(MESSAGE)), body.signature, bob.publicKey)).toBe(true);
  });

  it("posts the key's limits as the contract's scope, and takes the contract's 202", async () => {
    const extrinsic = `0x${"ab".repeat(32)}`;
    const { fetch, rest } = gateway(202, { extrinsic });
    const { signer } = extension();
    const v = V.vectors[1];
    const r = { main: BOB, proxy: v.proxy, scope: v.scope, expires_at: v.expires_at };
    const reply = await registerWithSponsor({ rest, binding: FIXTURE, enabled: true }, walletKey(BOB, signer), r);
    expect(reply).toEqual({ extrinsic });
    const body = JSON.parse(String((fetch.mock.calls[0] as [string, RequestInit])[1].body));
    expect(Object.keys(body)).toEqual(["main", "proxy", "scope", "expires_at", "signature"]);
    expect(body.scope).toEqual(v.scope);
    expect(sr25519Verify(u8aWrapBytes(hexToU8a(v.message)), body.signature, bob.publicKey)).toBe(true);
  });

  it("says plainly when the gateway has no sponsor yet, and passes any other refusal on as it is", async () => {
    const missing = gateway(404, { error: "no such endpoint" });
    const key = keyFromPair(bob);
    const refused = registerWithSponsor({ rest: missing.rest, binding: FIXTURE, enabled: true }, key, REQUEST);
    await expect(refused).rejects.toMatchObject({
      kind: "not_found",
      status: 404,
      endpoint: "POST /v1/sponsor/register",
      message: SPONSOR_MISSING,
    });
    const closed = gateway(503, { error: "order entry is closed: the last snapshot has not been accepted" });
    const other = registerWithSponsor({ rest: closed.rest, binding: FIXTURE, enabled: true }, key, REQUEST);
    await expect(other).rejects.toMatchObject({ kind: "order_entry_closed", status: 503 });
  });

  it("takes a reply it cannot read as an error, never as a registration", async () => {
    const odd = gateway(200, ["submitted"]);
    const refused = registerWithSponsor({ rest: odd.rest, binding: FIXTURE, enabled: true }, keyFromPair(bob), REQUEST);
    await expect(refused).rejects.toMatchObject({ kind: "malformed" });
  });
});

describe("the sponsor endpoint's refusals (ruling 81)", () => {
  // The contract's statuses and names, and the kind each keeps; the sentences are the endpoint's own.
  const REFUSED: [number, keyof typeof SPONSOR_REFUSALS, VenueErrorKind][] = [
    [400, "bad_request", "bad_request"],
    [400, "bad_signature", "bad_signature"],
    [400, "expired", "bad_request"],
    [400, "expiry_too_far", "bad_request"],
    [403, "below_sponsor_minimum", "forbidden"],
    [409, "proxy_registered", "conflict"],
    [409, "authorisation_used", "conflict"],
    [409, "too_many_keys", "conflict"],
    [429, "rate_limited", "rate_limited"],
    [503, "sponsor_unavailable", "unavailable"],
  ];

  it.each(REFUSED)("%i %s is said in words, keeping its status, its name and a kind", async (status, reason, kind) => {
    const { rest } = gateway(status, { error: "a sentence of the endpoint's own", reason });
    const refused = registerWithSponsor({ rest, binding: FIXTURE, enabled: true }, keyFromPair(bob), REQUEST);
    const endpoint = "POST /v1/sponsor/register";
    await expect(refused).rejects.toMatchObject({ kind, status, reason, endpoint, message: SPONSOR_REFUSALS[reason] });
  });

  it("has words for each refusal of the contract and no other, none naming an internal term", () => {
    expect(Object.keys(SPONSOR_REFUSALS).sort()).toEqual(REFUSED.map(([, reason]) => reason).sort());
    for (const words of Object.values(SPONSOR_REFUSALS)) expect(words).toMatch(/^[A-Z][^_]*\.$/);
  });

  it("is SPONSOR_MISSING on a 404 with no body, as a venue that offers no sponsorship answers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockResolvedValue(new Response(null, { status: 404 }));
    const rest = {...createVenueRest({ baseUrl: BASE, fetch }), challenge: gateway(200, {}).rest.challenge};
    const refused = registerWithSponsor({ rest, binding: FIXTURE, enabled: true }, keyFromPair(bob), REQUEST);
    await expect(refused).rejects.toMatchObject({ kind: "not_found", status: 404, message: SPONSOR_MISSING });
  });

  it("keeps the gateway's sentence for a name the contract does not list", async () => {
    const message = "the body may be at most 16384 bytes";
    const { rest } = gateway(413, { error: message, reason: "too_large" });
    const refused = registerWithSponsor({ rest, binding: FIXTURE, enabled: true }, keyFromPair(bob), REQUEST);
    await expect(refused).rejects.toMatchObject({ kind: "too_large", status: 413, reason: "too_large", message });
  });
});
