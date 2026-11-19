// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import { hexToU8a, stringToU8a, u8aToHex } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { decodeSummary, encodeSummary, signingMessage, toBinding } from "./codec";
import { VenueError } from "./errors";
import { concat, u32, u64 } from "./scale";
import V from "./fixtures/signing-vectors.json";

/*
 * The settlement pallet's published vectors (docs/signing-vectors.json at d36488f, copied byte for
 * byte). They sign a snapshot and a dispute rather than a client request, through the same preimage
 * every client signature uses: blake2_256(domain ++ genesis_hash ++ SCALE(venue_id) ++ SCALE(payload)).
 * The summary ends with outcomes_root since pallet spec §18.14 ruling 79: 198 bytes, a 247-byte preimage.
 */
beforeAll(async () => {
  await cryptoWaitReady();
});

// formats.md §1, SnapshotSummary, through the layer's own codec.
const summary = () => encodeSummary(V.summary);

const dispute = () => concat(u64(V.dispute.snapshot_id), u64(V.dispute.set_id));

describe("docs/signing-vectors.json", () => {
  it("encodes the venue id and the summary as the pallet does, outcomes_root last", () => {
    expect(u8aToHex(u32(V.venue_id))).toBe(V.venue_id_scale);
    expect(summary().length).toBe(198);
    expect(u8aToHex(summary())).toBe(V.summary_scale);
    expect(u8aToHex(summary().subarray(166))).toBe(V.summary.outcomes_root);
  });

  it("decodes the summary's 198 bytes to the vector's fields, and refuses a byte more or less", () => {
    expect(decodeSummary(hexToU8a(V.summary_scale))).toEqual(V.summary);
    expect(() => decodeSummary(hexToU8a(`${V.summary_scale}00`))).toThrow(/left over/);
    expect(() => decodeSummary(hexToU8a(V.summary_scale).subarray(0, 197))).toThrow(RangeError);
    // The 166 bytes of a summary from before ruling 79 are not a summary any more.
    expect(() => decodeSummary(hexToU8a(V.summary_scale).subarray(0, 166))).toThrow(RangeError);
  });

  it("refuses a root that is not 32 bytes, before anything is signed", () => {
    const short = { ...V.summary, outcomes_root: V.summary.outcomes_root.slice(0, -2) };
    expect(() => encodeSummary(short)).toThrow(VenueError);
    expect(() => encodeSummary(short)).toThrow(/outcomes_root is not 32 bytes/);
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
