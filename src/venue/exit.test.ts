// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { hexToU8a, u8aToHex } from "@polkadot/util";
import { blake2AsHex, cryptoWaitReady } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { decodeLedger, encodeLedgerLeaf } from "./codec";
import { VenueError } from "./errors";
import { exitArguments, exitProofs, type ExitChain } from "./exit";
import RAW from "./fixtures/exit-proof-vectors.json?raw";
import V from "./fixtures/exit-proof-vectors.json";

/*
 * The venue's exit-proof vectors (docs/exit-proof-vectors.json at 738a2c5, copied byte for byte): a
 * five-leaf ledger as an archive publishes it, its root, and for six accounts their deposit logs and
 * the arguments `venue-verifier exit-proof` prints (pallet spec §18.14 ruling 76).
 */
beforeAll(async () => {
  await cryptoWaitReady();
});

const BASE = { snapshot_id: V.snapshot_id, balance_root: V.balance_root, last_ingress_nonce: V.last_ingress_nonce };
const LEDGER = () => decodeLedger(hexToU8a(V.ledger_scale));
const logsOf = (exit: (typeof V.exits)[number]) =>
  exit.deposit_logs.map(({ asset, entries }) => ({ asset, entries: entries.map(([n, a]) => [Number(n), String(a)] as [number, string]) }));
const ALICE = V.exits[0];
const ARCHIVE = "http://127.0.0.1:9100/archive";

describe("the published ledger (formats.md §2, §9)", () => {
  it("decodes to the vectors' five leaves, each re-encoding to its SCALE and hashing to its hash", () => {
    const ledger = LEDGER();
    expect(ledger).toEqual(V.leaves.map(({ account, asset, free, reserved }) => ({ account, asset, free, reserved })));
    ledger.forEach((leaf, i) => {
      const scale = encodeLedgerLeaf(leaf);
      expect(u8aToHex(scale)).toBe(V.leaves[i].scale);
      expect(blake2AsHex(scale, 256)).toBe(V.leaves[i].hash);
    });
  });

  it("is read to its last byte: a byte more, a byte less or a longer count is refused", () => {
    expect(() => decodeLedger(hexToU8a(`${V.ledger_scale}00`))).toThrow(/left over/);
    expect(() => decodeLedger(hexToU8a(V.ledger_scale.slice(0, -2)))).toThrow(RangeError);
    expect(() => decodeLedger(hexToU8a(`0x18${V.ledger_scale.slice(4)}`))).toThrow(RangeError);
    // A count of five written in two bytes is not SCALE's shortest form, which the archive never writes.
    expect(() => decodeLedger(hexToU8a(`0x1500${V.ledger_scale.slice(4)}`))).toThrow(/shortest form/);
    expect(decodeLedger(hexToU8a("0x00"))).toEqual([]);
  });
});

describe("exit arguments (pallet spec §18.14 ruling 76)", () => {
  it("are the command's for every account of the vectors, byte for byte", () => {
    const ledger = LEDGER();
    for (const exit of V.exits) {
      expect(JSON.stringify(exitArguments(BASE, ledger, exit.account, logsOf(exit)))).toBe(JSON.stringify(exit.arguments));
    }
  });

  it("rebuild the whole vectors file from this layer's own encoder, tree and arguments", () => {
    const ledger = LEDGER();
    const rebuilt = {
      balance_root: V.balance_root,
      description: V.description,
      exits: V.exits.map((exit) => ({
        account: exit.account,
        arguments: exitArguments(BASE, ledger, exit.account, logsOf(exit)),
        deposit_logs: exit.deposit_logs,
      })),
      last_ingress_nonce: V.last_ingress_nonce,
      leaves: ledger.map((leaf, index) => {
        const scale = encodeLedgerLeaf(leaf);
        const { account, asset, free, reserved } = leaf;
        return { account, asset, free, hash: blake2AsHex(scale, 256), index, reserved, scale: u8aToHex(scale) };
      }),
      ledger_scale: `0x14${ledger.map((leaf) => u8aToHex(encodeLedgerLeaf(leaf)).slice(2)).join("")}`,
      snapshot_id: V.snapshot_id,
    };
    expect(JSON.stringify(rebuilt, null, 2)).toBe(RAW.trimEnd());
  });

  it("take an account in any SS58 format or as hex, and give it back in the gateway's format", () => {
    const hex = u8aToHex(hexToU8a(V.leaves[3].scale).subarray(0, 32));
    expect(JSON.stringify(exitArguments(BASE, LEDGER(), hex, logsOf(ALICE)))).toBe(JSON.stringify(ALICE.arguments));
  });

  it("give an asset deposited since the base its own arguments with no leaf, and none for a deposit the base covers", () => {
    const ledger = LEDGER();
    const [, bob, covered, , depositOnly, nothing] = V.exits;
    expect(exitArguments(BASE, ledger, bob.account, logsOf(bob))[1]).toMatchObject({ asset: "local:7", leaf: null, proof: null });
    expect(exitArguments(BASE, ledger, covered.account, logsOf(covered))).toHaveLength(1);
    expect(exitArguments(BASE, ledger, depositOnly.account, logsOf(depositOnly))).toEqual(depositOnly.arguments);
    expect(exitArguments(BASE, ledger, nothing.account, [])).toEqual([]);
  });

  it("refuse a ledger whose root is not the chain's, so the archive is trusted for nothing", () => {
    const ledger = LEDGER();
    ledger[1] = { ...ledger[1], free: "1000000000001" };
    const refused = () => exitArguments(BASE, ledger, ALICE.account, logsOf(ALICE));
    expect(refused).toThrow(VenueError);
    expect(refused).toThrow(/has the root 0x[0-9a-f]{64}, the chain holds 0x3fcc26b9.*: refused/);
    const elsewhere = { ...BASE, balance_root: `0x${"00".repeat(32)}` };
    expect(() => exitArguments(elsewhere, LEDGER(), ALICE.account, [])).toThrow(/refused/);
  });

  it("prove the last leaf of an odd level with its own hash, and an empty ledger has the zero root", () => {
    const [, local7] = exitArguments(BASE, LEDGER(), ALICE.account, []);
    expect(local7.proof?.[0]).toBe(V.leaves[4].hash);
    expect(exitArguments({ ...BASE, balance_root: `0x${"00".repeat(32)}` }, [], ALICE.account, [])).toEqual([]);
  });
});

// The chain as chain.ts reads it, for the vectors' snapshot.
const chain = (over: Partial<Awaited<ReturnType<ExitChain>>> = {}): ExitChain =>
  vi.fn(async () => ({
    record: { governance: false, summary: BASE },
    archiveUrl: `${ARCHIVE}/`,
    logs: logsOf(ALICE),
    ...over,
  }));
const archive = (status = 200, body: Uint8Array | string = hexToU8a(V.ledger_scale)) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  fetch.mockResolvedValue(new Response(body, { status }));
  return fetch;
};

describe("exitProofs, from the chain and the archive it names", () => {
  it("reads the base's ledger at <archive_url>/snapshots/<id>/ledger.scale and returns the command's arguments", async () => {
    const fetch = archive();
    const args = await exitProofs({ chain: chain(), account: ALICE.account, fetch });
    expect(fetch).toHaveBeenCalledWith(`${ARCHIVE}/snapshots/7/ledger.scale`);
    expect(JSON.stringify(args)).toBe(JSON.stringify(ALICE.arguments));
  });

  it("takes another copy of the archive, such as an IPFS gateway's, and still checks its root", async () => {
    const fetch = archive();
    await exitProofs({ chain: chain(), account: ALICE.account, archive: "https://ipfs.example/ipfs/cid", fetch });
    expect(fetch).toHaveBeenCalledWith("https://ipfs.example/ipfs/cid/snapshots/7/ledger.scale");
    const other = hexToU8a(V.ledger_scale);
    other[other.length - 1] ^= 1;
    await expect(exitProofs({ chain: chain(), account: ALICE.account, fetch: archive(200, other) })).rejects.toThrow(/refused/);
  });

  it("names what stops it: no base, a governance base, an archive a browser cannot read, a missing or broken ledger", async () => {
    const run = (c: ExitChain, fetch = archive()) => exitProofs({ chain: c, account: ALICE.account, fetch });
    await expect(run(chain({ record: null }))).rejects.toMatchObject({ kind: "not_found", message: expect.stringMatching(/no snapshot/) });
    const governance = chain({ record: { governance: true, summary: BASE } });
    await expect(run(governance)).rejects.toThrow("snapshot 7, the highest live, is a governance recovery");
    // The testnet's VenueEndpoints names a directory on its host, which no browser can read.
    await expect(run(chain({ archiveUrl: "/var/lib/venue/archive" }))).rejects.toMatchObject({
      kind: "config",
      message: "the archive's URL is /var/lib/venue/archive, which a browser cannot read: pass its http(s) URL",
    });
    await expect(run(chain({ archiveUrl: "" }))).rejects.toThrow("not set on chain");
    await expect(run(chain(), archive(404, "not found"))).rejects.toMatchObject({ kind: "not_found", message: "the archive holds no snapshots/7/ledger.scale" });
    await expect(run(chain(), archive(502, "bad gateway"))).rejects.toMatchObject({ kind: "server", status: 502 });
    await expect(run(chain(), archive(200, "<html>"))).rejects.toMatchObject({ kind: "malformed", message: expect.stringMatching(/does not decode/) });
    const offline = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(run(chain(), offline)).rejects.toMatchObject({ kind: "network", message: expect.stringMatching(/Failed to fetch/) });
  });
});

it("rebuilds the published outcomes root using the same tree as an exit proof", async () => {
  const { merkleLevels } = await import("./exit");
  const { default: vector } = await import("./fixtures/outcomes-vectors.json");
  const levels = merkleLevels(vector.records.map(({ leaf_hash }) => hexToU8a(leaf_hash)));
  expect(u8aToHex(levels[levels.length - 1][0])).toBe(vector.outcomes_root);
});

it("names the same snapshot ledger for the saved-file instructions and archive reader", async () => {
  const { exitLedgerPath } = await import("./exit");
  expect(exitLedgerPath(83)).toBe("snapshots/83/ledger.scale");
});
