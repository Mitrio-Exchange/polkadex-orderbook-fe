// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import type { KeyringPair } from "@polkadot/keyring/types";
import type { Signer } from "@polkadot/types/types";
import { hexToU8a, stringToU8a, u8aToHex, u8aWrapBytes } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DOMAIN, accountBytes, encodeRegistration, signingMessage, toBinding } from "./codec";
import { VenueError } from "./errors";
import { createVenueRest } from "./rest";
import { keyFromPair, signRegistration, walletKey } from "./signer";
import { SPONSOR_MISSING, SPONSOR_OFF, registerWithSponsor } from "./sponsor";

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

const gateway = (status: number, body: unknown) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  fetch.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { fetch, rest: createVenueRest({ baseUrl: BASE, fetch }) };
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
