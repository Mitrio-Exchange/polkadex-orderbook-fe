// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { hexToU8a, u8aToHex } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { DOMAIN, accountBytes, encodeCancel, encodeOrder, encodeWithdraw, signingMessage, toBinding } from "./codec";
import DRY from "./fixtures/dry-run.json";
import { u32 } from "./scale";
import { signCancel, signOrder, signWithdraw, type VenueKey } from "./signer";

/*
 * `venue-engine client --dry-run`, run with the release binary installed for the private testnet
 * redeploy at bce9c5f (its sha256 is in the fixture), over two genesis hashes, venue ids from 0 to
 * u32::MAX, every order form the CLI offers, and the largest amounts and nonces a body can carry;
 * and the requests a tester sends on the testnet itself, under its genesis and venue 0. The gateway
 * rebuilds the request from the body and checks the signature over it (api.md §5), so our bytes,
 * our message and our body must be the binary's, and its signature must verify on ours.
 */
const TESTNET = "0xe28fee3a101456781a10d4904289bff183716d0eaaebed07a990c295be31655c";
beforeAll(async () => {
  await cryptoWaitReady();
});

type Case = (typeof DRY.cases)[number];
const flag = (c: Case, name: string) => c.argv[c.argv.indexOf(name) + 1];
const replay = (address: string, signature: string): VenueKey => ({ address, sign: () => hexToU8a(signature) });

const ours = async (c: Case) => {
  const binding = toBinding(c.genesis_hash, Number(flag(c, "--venue-id")));
  const { signature, ...fields } = c.body as Record<string, never>;
  if (c.domain === DOMAIN.order) {
    return { binding, signer: fields.proxy, scale: encodeOrder(fields), body: await signOrder(binding, replay(fields.proxy, signature), fields) };
  }
  if (c.domain === DOMAIN.cancel) {
    const request = { ...fields, order_id: Number(flag(c, "--order-id")) } as never;
    const signed = await signCancel(binding, replay(fields.proxy, signature), request);
    return { binding, signer: fields.proxy, scale: encodeCancel(request), body: signed.body };
  }
  return { binding, signer: fields.main, scale: encodeWithdraw(fields), body: await signWithdraw(binding, replay(fields.main, signature), fields) };
};

describe("venue-engine client --dry-run (release binary)", () => {
  it("covers every domain, under made-up genesis hashes and under the testnet's own", () => {
    const domains = (testnet: boolean) =>
      new Set(DRY.cases.filter((c) => (c.genesis_hash === TESTNET) === testnet).map((c) => c.domain));
    expect(DRY.cases).toHaveLength(13);
    expect(domains(true)).toEqual(new Set(["venue-order", "venue-cancel", "venue-withdraw"]));
    expect(domains(false)).toEqual(new Set(["venue-order", "venue-cancel", "venue-withdraw"]));
    expect([DOMAIN.order, DOMAIN.cancel, DOMAIN.withdraw]).toEqual(["venue-order", "venue-cancel", "venue-withdraw"]);
  });

  it.each(DRY.cases.map((c, i) => [i, c] as const))("case %i: the same bytes, message and body", async (_, c) => {
    const { binding, signer, scale, body } = await ours(c);
    expect(c.venue_id).toBe(`${binding.venueId} (${u8aToHex(u32(binding.venueId))})`);
    expect(u8aToHex(scale)).toBe(c.scale);
    const message = signingMessage(c.domain, binding, scale);
    expect(u8aToHex(message)).toBe(c.message);
    expect(sr25519Verify(message, c.signature, accountBytes(signer))).toBe(true);
    expect(JSON.stringify(body)).toBe(JSON.stringify(c.body));
  });
});
