// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import { hexToU8a, u8aToHex } from "@polkadot/util";
import { blake2AsHex, cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it } from "vitest";

import {
  DOMAIN,
  accountBytes,
  amount,
  assetBytes,
  decodeWithdrawal,
  encodeBulkCancel,
  encodeCancel,
  encodeOrder,
  encodeWithdraw,
  marketBytes,
  signingMessage,
  ss58,
  toBinding,
  type OrderInput,
} from "./codec";
import { VenueError } from "./errors";
import DETERMINISM from "./fixtures/determinism.json";
import { reader } from "./scale";

// api.md §5: the determinism fixture's chain and venue, which every worked example is signed for.
const FIXTURE = toBinding(`0x${"5a".repeat(32)}`, 0);
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const BOB_PROXY = "5C7whn5ZMJjkA74e51jMLK99RbqCo4BFKpLse5zgcU8zry3a";

beforeAll(async () => {
  await cryptoWaitReady();
});

/*
 * api.md §5.1 to §5.3, each the output of `venue-engine client ... --dry-run`. The signatures are
 * real ones from that run: sr25519 is randomised, so they are verified rather than reproduced.
 *
 * api.md §5.1 prints the order's 143 bytes since 5d72164, the order type's tag among them; at
 * bce9c5f it printed 144 with the tag missing, so until then the message and the signature pinned
 * the order instead. Now the bytes are pinned as well, and agree with formats.md §4 and with every
 * order the engine wrote into the determinism fixture.
 */
const ORDER: OrderInput = {
  main: BOB,
  proxy: BOB_PROXY,
  market: "native_local:7",
  side: "buy",
  order_type: { type: "limit", price: 1000n, qty: 5_000_000_000n, tif: "gtc", post_only: false },
  nonce: 7,
  expires_at_ms: null,
};

describe("api.md worked examples (venue-engine client --dry-run)", () => {
  it("derives //Bob and //Bob//proxy to the accounts the examples name", () => {
    const keyring = new Keyring({ type: "sr25519", ss58Format: 42 });
    expect(keyring.addFromUri("//Bob").address).toBe(BOB);
    expect(keyring.addFromUri("//Bob//proxy").address).toBe(BOB_PROXY);
  });

  it("§5.1 order: our bytes give the documented message, and its signature verifies", () => {
    const scale = encodeOrder(ORDER);
    const message = signingMessage(DOMAIN.order, FIXTURE, scale);
    expect(scale.length).toBe(143);
    expect(u8aToHex(scale)).toBe(
      "0x8eaf04151687736326c9fea17e25fc5287613693c912909cb226aa4794f26a48" +
        "02785930bc990faf593e741435801a0834842618025b6e4aece5b4b096986950" +
        "000107000000000000000000000000000000" +
        "00" +
        "00" +
        "e8030000000000000000000000000000" +
        "00f2052a010000000000000000000000" +
        "0000" +
        "00000000000000000000000000000000" +
        "0700000000000000" +
        "00"
    );
    expect(u8aToHex(message)).toBe("0x373454a3ab12bca223e0752da35e1677da8d64a645db1877332a3d9359ebae27");
    expect(
      sr25519Verify(
        message,
        "0xa24dd62000fcf27d0323694fc288527175f5ed1b9b38a4b3db25804b45e941011a9d32b11260c83b04542f4b3046d15c3489caf5ec57e5540839d7bcc19ae383",
        accountBytes(BOB_PROXY)
      )
    ).toBe(true);
  });

  it("§5.2 cancel: the documented bytes, message and signature", () => {
    const scale = encodeCancel({ main: BOB, proxy: BOB_PROXY, order_id: 42, nonce: 8 });
    const message = signingMessage(DOMAIN.cancel, FIXTURE, scale);
    expect(u8aToHex(scale)).toBe(
      "0x8eaf04151687736326c9fea17e25fc5287613693c912909cb226aa4794f26a48" +
        "02785930bc990faf593e741435801a0834842618025b6e4aece5b4b096986950" +
        "2a00000000000000" +
        "0800000000000000"
    );
    expect(u8aToHex(message)).toBe("0xe15e6a3c07143d80ae3e947b6f00e62607d5aff84f5425f169308cce8d8080e8");
    expect(
      sr25519Verify(
        message,
        "0x2a3dc88f93eb20c0834e13e0abba94db34cd5caa1de812e6bc9e4ccde6d2d95a9a731dbf8a4dabdf05eb91a8c4faf05c1e20152dfeaedeeb456af4eee4a55786",
        accountBytes(BOB_PROXY)
      )
    ).toBe(true);
  });

  it("§5.3 withdrawal: the documented bytes, message and signature, by the main account", () => {
    const scale = encodeWithdraw({ main: BOB, asset: "native", amount: "1000000000", nonce: 9 });
    const message = signingMessage(DOMAIN.withdraw, FIXTURE, scale);
    expect(u8aToHex(scale)).toBe(
      "0x8eaf04151687736326c9fea17e25fc5287613693c912909cb226aa4794f26a48" +
        "00" +
        "00ca9a3b000000000000000000000000" +
        "0900000000000000"
    );
    expect(u8aToHex(message)).toBe("0x3dcb47088d657b0059141929d0672d67c29c2646a8d1e6d5393a459a0c665a76");
    const signature =
      "0x56e38448a2cabf3a9c5be5f93ea2862790799378e501f7616a33bc1796646176d2003a676f11f1c7aadb2b63958249e73445eee9299a22f53a68c5fef2255587";
    expect(sr25519Verify(message, signature, accountBytes(BOB))).toBe(true);
    // Rule 12's counterpart: the same signature does not verify for the proxy, so the check can fail.
    expect(sr25519Verify(message, signature, accountBytes(BOB_PROXY))).toBe(false);
  });

  it("binds the venue: the same order for venue 1 or another chain is another message", () => {
    const scale = encodeOrder(ORDER);
    const here = u8aToHex(signingMessage(DOMAIN.order, FIXTURE, scale));
    expect(u8aToHex(signingMessage(DOMAIN.order, toBinding(`0x${"5a".repeat(32)}`, 1), scale))).not.toBe(here);
    expect(u8aToHex(signingMessage(DOMAIN.order, toBinding(`0x${"5b".repeat(32)}`, 0), scale))).not.toBe(here);
    expect(u8aToHex(signingMessage(DOMAIN.cancel, FIXTURE, scale))).not.toBe(here);
  });
});

describe("formats.md worked bytes", () => {
  it("§4: the worked order request is 143 bytes, field for field", () => {
    const scale = encodeOrder({
      main: `0x${"01".repeat(32)}`,
      proxy: `0x${"02".repeat(32)}`,
      market: "native_local:7",
      side: "buy",
      order_type: { type: "limit", price: "250", qty: "1000", tif: "gtc" },
      client_id: `0x${"cd".repeat(16)}`,
      nonce: 4,
    });
    expect(u8aToHex(scale)).toBe(
      "0x" +
        "01".repeat(32) +
        "02".repeat(32) +
        "00" +
        "01" +
        "07" +
        "00".repeat(15) +
        "00" +
        "00" +
        "fa" +
        "00".repeat(15) +
        "e803" +
        "00".repeat(14) +
        "00" +
        "00" +
        "cd".repeat(16) +
        "0400000000000000" +
        "00"
    );
  });

  it("§1: AssetId::Local(2) is 17 bytes, and a market is base then quote", () => {
    expect(u8aToHex(assetBytes("local:2"))).toBe("0x0102000000000000000000000000000000");
    expect(u8aToHex(assetBytes("native"))).toBe("0x00");
    expect(u8aToHex(marketBytes("local:2_native"))).toBe("0x010200000000000000000000000000000000");
  });

  it("§1: the worked Withdrawal leaf decodes to its fields", () => {
    const account = `0x${"11".repeat(32)}`;
    const leaf =
      "0x01000000" + "11".repeat(32) + "0300000000000000" + "11".repeat(32) + "01" + "02" + "00".repeat(15) + "09" + "00".repeat(15);
    expect(decodeWithdrawal(leaf)).toEqual({
      index: 1,
      withdrawal_id: { account: ss58(account), nonce: 3 },
      account: ss58(account),
      asset: "local:2",
      amount: "9",
    });
    expect(() => decodeWithdrawal(`${leaf}00`)).toThrow(/left over/);
    expect(() => decodeWithdrawal(leaf.slice(0, -2))).toThrow(RangeError);
  });

  it("§4: a bulk cancel's market is an Option, absent meaning every market", () => {
    const every = encodeBulkCancel({ main: BOB, proxy: BOB_PROXY, nonce: 9 });
    const one = encodeBulkCancel({ main: BOB, proxy: BOB_PROXY, market: "native_local:7", nonce: 9 });
    expect(u8aToHex(every.subarray(64))).toBe("0x" + "00" + "0900000000000000");
    expect(u8aToHex(one.subarray(64))).toBe(`0x01${u8aToHex(marketBytes("native_local:7")).slice(2)}0900000000000000`);
  });
});

/*
 * Every signed request the engine wrote into its determinism fixture (docs/engine/fixtures/
 * determinism, each segment carried as hex beside the hash its manifest gives): each is decoded
 * here, encoded again by this client, and must come out byte for byte the same, with the engine's
 * own signature verifying over our message.
 */
const SEGMENTS = DETERMINISM.segments.map((segment) => ({ ...segment, bytes: hexToU8a(segment.bytes) }));

// formats.md §6: a segment is records of a u32 LE length and that many bytes of SCALE(LogEntry).
const entries = () =>
  SEGMENTS.flatMap(({ bytes }) => {
    const out: { seq: number; tag: number; payload: Uint8Array }[] = [];
    for (let at = 0; at < bytes.length; ) {
      const length = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(0, true);
      const entry = bytes.subarray(at + 4, at + 4 + length);
      out.push({ seq: Number(reader(entry.subarray(0, 8)).uint(8)), tag: entry[18], payload: entry.subarray(19) });
      at += 4 + length;
    }
    return out;
  });

const TIFS = ["gtc", "ioc", "fok"] as const;

const decodeRequest = (tag: number, bytes: Uint8Array) => {
  const r = reader(bytes);
  const account = () => u8aToHex(r.take(32));
  const asset = () => (r.uint(1) === 0n ? "native" : `local:${r.uint(16)}`);
  if (tag === 3) {
    const value = { main: account(), asset: asset(), amount: r.uint(16), nonce: Number(r.uint(8)) };
    r.end();
    return { kind: "withdraw" as const, signer: value.main, scale: encodeWithdraw(value), domain: DOMAIN.withdraw };
  }
  const main = account();
  const proxy = account();
  if (tag === 2) {
    const value = { main, proxy, order_id: Number(r.uint(8)), nonce: Number(r.uint(8)) };
    r.end();
    return { kind: "cancel" as const, signer: proxy, scale: encodeCancel(value), domain: DOMAIN.cancel };
  }
  const market = `${asset()}_${asset()}`;
  const side = r.uint(1) === 0n ? ("buy" as const) : ("sell" as const);
  const order_type =
    r.uint(1) === 0n
      ? { type: "limit" as const, price: r.uint(16), qty: r.uint(16), tif: TIFS[Number(r.uint(1))], post_only: r.uint(1) === 1n }
      : { type: "market" as const, qty: r.uint(16) };
  const client_id = u8aToHex(r.take(16));
  const nonce = Number(r.uint(8));
  const expires_at_ms = r.uint(1) === 1n ? Number(r.uint(8)) : null;
  r.end();
  const value = { main, proxy, market, side, order_type, client_id, nonce, expires_at_ms };
  return { kind: "order" as const, signer: proxy, scale: encodeOrder(value), domain: DOMAIN.order, value };
};

describe("the engine's own signed requests (determinism fixture)", () => {
  const signed = () =>
    entries()
      .filter(({ tag }) => tag === 1 || tag === 2 || tag === 3)
      .map(({ tag, payload }) => ({
        request: payload.subarray(0, payload.length - 64),
        signature: payload.subarray(payload.length - 64),
        decoded: decodeRequest(tag, payload.subarray(0, payload.length - 64)),
      }));

  it("is the engine's own log: each segment hashes to its manifest, and seqs run 1 to 78 unbroken", () => {
    for (const { bytes, segment_hash } of SEGMENTS) expect(blake2AsHex(bytes, 256)).toBe(segment_hash);
    expect(entries().map(({ seq }) => seq)).toEqual(Array.from({ length: 78 }, (_, i) => i + 1));
  });

  it("holds the requests this test claims to check, every variant among them", () => {
    const all = signed();
    const count = (kind: string) => all.filter(({ decoded }) => decoded.kind === kind).length;
    expect([count("order"), count("cancel"), count("withdraw")]).toEqual([25, 4, 4]);
    const orders = all.flatMap(({ decoded }) => (decoded.kind === "order" ? [decoded.value] : []));
    expect(orders.some((o) => o.order_type.type === "market")).toBe(true);
    expect(orders.some((o) => o.order_type.type === "limit" && o.order_type.post_only)).toBe(true);
    expect(new Set(orders.map((o) => (o.order_type.type === "limit" ? o.order_type.tif : "market")))).toEqual(
      new Set(["gtc", "ioc", "fok", "market"])
    );
    expect(orders.some((o) => o.expires_at_ms !== null)).toBe(true);
    expect(new Set(orders.map((o) => o.side))).toEqual(new Set(["buy", "sell"]));
  });

  it("encodes each one byte for byte, and the engine's signature verifies over our message", () => {
    for (const { request, signature, decoded } of signed()) {
      expect(u8aToHex(decoded.scale)).toBe(u8aToHex(request));
      expect(sr25519Verify(signingMessage(decoded.domain, FIXTURE, decoded.scale), signature, decoded.signer)).toBe(true);
    }
  });
});

describe("text forms (api.md §2)", () => {
  const refused = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return error instanceof VenueError && error.kind === "invalid";
    }
    return false;
  };

  it("amounts: digits only, one spelling each, up to a u128", () => {
    for (const ok of ["0", "1", "1000", ((1n << 128n) - 1n).toString()]) expect(refused(() => amount(ok, "x"))).toBe(false);
    for (const bad of ["", "+1", "-1", "01", "1.0", "1e3", " 1", "1 ", "0x10", (1n << 128n).toString()]) {
      expect(refused(() => amount(bad, "x"))).toBe(true);
    }
    expect(refused(() => amount(-1n, "x"))).toBe(true);
  });

  it("assets and markets: the canonical forms the gateway renders, and nothing looser", () => {
    for (const ok of ["native", "local:0", "local:7"]) expect(refused(() => assetBytes(ok))).toBe(false);
    for (const bad of ["Native", "local:", "local:07", "local:+7", "local:-1", "usdt", ""]) {
      expect(refused(() => assetBytes(bad))).toBe(true);
    }
    expect(refused(() => marketBytes("native_local:7"))).toBe(false);
    for (const bad of ["native", "native_", "native_local:7_native", "native-local:7", ""]) {
      expect(refused(() => marketBytes(bad))).toBe(true);
    }
  });

  it("accounts: SS58 of any network or 0x and 32 bytes, compared by their bytes", () => {
    const bytes = accountBytes(BOB);
    expect(u8aToHex(accountBytes(u8aToHex(bytes)))).toBe(u8aToHex(bytes));
    expect(ss58(new Keyring({ type: "sr25519", ss58Format: 88 }).addFromUri("//Bob").address)).toBe(BOB);
    for (const bad of ["", "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694tz", "0x1234"]) {
      expect(refused(() => accountBytes(bad))).toBe(true);
    }
  });

  it("refuses a nonce a JSON number cannot carry exactly, before any bytes are signed", () => {
    expect(refused(() => encodeCancel({ main: BOB, proxy: BOB_PROXY, order_id: 1, nonce: 2 ** 53 }))).toBe(true);
    expect(refused(() => encodeCancel({ main: BOB, proxy: BOB_PROXY, order_id: 1.5, nonce: 1 }))).toBe(true);
  });
});

it("decodes both asset keys in a signed fill, preserving a u128 local id", async () => {
  const { readAsset } = await import("./codec");
  const pair = reader(marketBytes("native_local:340282366920938463463374607431768211455"));
  expect(readAsset(pair)).toBe("native");
  expect(readAsset(pair)).toBe("local:340282366920938463463374607431768211455");
  pair.end();
});
