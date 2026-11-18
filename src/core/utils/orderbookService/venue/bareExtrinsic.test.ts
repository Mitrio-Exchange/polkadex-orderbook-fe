// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Metadata } from "@polkadot/types";
import { TypeRegistry } from "@polkadot/types/create";
import { decorateExtrinsics } from "@polkadot/types/metadata/decorate/extrinsics";
import metadata from "@polkadot/types-support/metadata/static-substrate";
import { compactAddLength, u8aConcat, u8aToHex } from "@polkadot/util";

import { CHAIN_TYPES } from "./bareExtrinsic";

const registryOf = (types?: typeof CHAIN_TYPES) => {
  const r = new TypeRegistry();
  if (types) r.register(types);
  const m = new Metadata(r, metadata);
  r.setMetadata(m);
  return { r, calls: decorateExtrinsics(r, m.asLatest, m.version) };
};
// An extrinsic as the chain writes it: its compact length, its version byte, then its body.
const framed = (version: number, body: Uint8Array) => u8aToHex(compactAddLength(u8aConcat(new Uint8Array([version]), body)));

describe("a block's bare version 5 inherent", () => {
  const plain = registryOf();
  const shim = registryOf(CHAIN_TYPES);
  const inherent = framed(5, plain.calls.timestamp.set(1_763_490_000_000).toU8a());
  const signed = (() => {
    const tx = shim.r.createType("Extrinsic", (shim.calls.balances.transferAllowDeath ?? shim.calls.balances.transfer)(`0x${"22".repeat(32)}`, 1));
    tx.signFake(`0x${"11".repeat(32)}`, { genesisHash: `0x${"ab".repeat(32)}`, blockHash: `0x${"ab".repeat(32)}`, nonce: 0,
      runtimeVersion: { specVersion: 1, transactionVersion: 1 } as never });
    return tx;
  })();

  it("is refused by @polkadot/types as it stands", () => {
    expect(() => plain.r.createType("Extrinsic", inherent)).toThrow("Unsupported unsigned extrinsic version 5");
  });

  it("is read as its call with the chain's types", () => {
    const tx = shim.r.createType("Extrinsic", inherent);
    expect(tx.isSigned).toBe(false);
    expect(`${tx.method.section}.${tx.method.method}`).toBe("timestamp.set");
  });

  it("leaves a block readable, and the app's own transaction found by its hash", () => {
    const block = shim.r.createType("SignedBlock", { block: { header: { number: 7 }, extrinsics: [inherent, signed.toHex()] } });
    const found = block.block.extrinsics.findIndex((tx) => tx.hash.eq(signed.hash));
    expect(found).toBe(1);
    expect(block.block.extrinsics[1].isSigned).toBe(true);
  });

  it("still refuses every other unknown version", () => {
    const body = plain.calls.timestamp.set(1).toU8a();
    expect(() => shim.r.createType("Extrinsic", framed(6, body))).toThrow("Unsupported unsigned extrinsic version 6");
    expect(() => shim.r.createType("Extrinsic", framed(0x85, body))).toThrow("Unsupported signed extrinsic version 5");
  });
});
