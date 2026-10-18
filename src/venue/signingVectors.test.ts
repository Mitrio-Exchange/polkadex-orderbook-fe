// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import { hexToU8a, stringToU8a, u8aToHex } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { signingMessage, toBinding } from "./codec";
import { concat, u32, u64, uint } from "./scale";
import V from "./fixtures/signing-vectors.json";

/*
 * The settlement pallet's published vectors (docs/signing-vectors.json, copied byte for byte). They
 * sign a snapshot and a dispute rather than a client request, through the same preimage every
 * client signature uses: blake2_256(domain ++ genesis_hash ++ SCALE(venue_id) ++ SCALE(payload)).
 */
beforeAll(async () => {
  await cryptoWaitReady();
});

// formats.md §1, SnapshotSummary: four u64, three H256, u32, u16, H256; 166 bytes.
const summary = () =>
  concat(
    u64(V.summary.snapshot_id),
    u64(V.summary.set_id),
    u64(V.summary.last_ingress_nonce),
    u64(V.summary.last_block),
    hexToU8a(V.summary.balance_root),
    hexToU8a(V.summary.order_log_hash),
    hexToU8a(V.summary.withdrawals_root),
    u32(V.summary.withdrawal_count),
    uint(V.summary.state_version, 2),
    hexToU8a(V.summary.state_root)
  );

const dispute = () => concat(u64(V.dispute.snapshot_id), u64(V.dispute.set_id));

describe("docs/signing-vectors.json", () => {
  it("encodes the venue id and the summary as the pallet does", () => {
    expect(u8aToHex(u32(V.venue_id))).toBe(V.venue_id_scale);
    expect(summary().length).toBe(166);
    expect(u8aToHex(summary())).toBe(V.summary_scale);
  });

  it("names the two domains by their raw ASCII bytes", () => {
    expect(u8aToHex(stringToU8a("vsop-snapshot"))).toBe(V.domain_prefix);
    expect(u8aToHex(stringToU8a("vsop-dispute"))).toBe(V.dispute.domain_prefix);
  });

  it("builds the snapshot and dispute messages of both venues with the client's own preimage", () => {
    const venue = (id: number) => toBinding(V.genesis_hash, id);
    expect(u8aToHex(signingMessage("vsop-snapshot", venue(0), summary()))).toBe(V.signed_message);
    expect(u8aToHex(signingMessage("vsop-snapshot", venue(1), summary()))).toBe(V.second_venue.signed_message);
    expect(u8aToHex(signingMessage("vsop-dispute", venue(0), dispute()))).toBe(V.dispute.message);
    expect(u8aToHex(signingMessage("vsop-dispute", venue(1), dispute()))).toBe(V.second_venue.dispute_message);
  });

  it("derives the vector's key from its seed and verifies its signatures", () => {
    const pair = new Keyring({ type: "sr25519" }).addFromUri(V.seed);
    expect(u8aToHex(pair.publicKey)).toBe(V.public_key);
    expect(sr25519Verify(V.signed_message, V.signature, V.public_key)).toBe(true);
    expect(V.signature_versioned).toBe(`0x00${V.signature.slice(2)}`);
    expect(sr25519Verify(V.dispute.message, `0x${V.dispute.signature_versioned.slice(4)}`, V.public_key)).toBe(true);
  });

  it("does not verify a venue's signature as the other venue's (the check can fail)", () => {
    expect(sr25519Verify(V.second_venue.signed_message, V.signature, V.public_key)).toBe(false);
  });
});
