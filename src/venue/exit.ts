// The forced exit's arguments (pallet spec §18.14 ruling 76, formats.md §9): the ledger the archive
// published for the chain's exit base, refused unless its §3 tree has the root the chain holds, then
// the account's leaves and its deposits since, as `venue-verifier exit-proof` prints them, so they
// match docs/exit-proof-vectors.json byte for byte. Nothing the archive says is trusted.
import { u8aEq, u8aToHex } from "@polkadot/util";
import { blake2AsU8a } from "@polkadot/util-crypto";

import { toastTitle } from "@/lib/notify/toastTitle";

import { accountBytes, decodeLedger, encodeLedgerLeaf, ss58, type LedgerLeaf } from "./codec";
import { VenueError } from "./errors";
import { browserFetch } from "./rest";
import { concat } from "./scale";

// The arguments of one exit(snapshot_id, account, asset, leaf) call, keyed in the command's order;
// leaf, index, count and proof are null for an asset deposited since the base with no leaf there.
export type ExitArguments = {
  account: string;
  asset: string;
  count: number | null;
  index: number | null;
  leaf: LedgerLeaf | null;
  proof: string[] | null;
  snapshot_id: number;
};

// The exit base's summary: Snapshots(HighestLive).summary on chain.
export type ExitBase = { snapshot_id: number; balance_root: string; last_ingress_nonce: number };

// DepositLog((account, asset)) of each allowlisted asset, as [ingress nonce, amount] entries.
export type DepositLogs = { asset: string; entries: [number, string][] }[];

// What the chain holds, read at its finalised head (chain.ts): the base's record, whether it is a
// governance recovery, the archive's URL from VenueEndpoints, and the account's deposit logs.
export type ExitChain = (account: string) => Promise<{
  record: { governance: boolean; summary: ExitBase } | null;
  archiveUrl: string;
  logs: DepositLogs;
}>;

const hash = (bytes: Uint8Array): Uint8Array => blake2AsU8a(bytes, 256);

// formats.md §3: every level, the leaves first; a node is blake2_256(left ++ right), and an odd level
// pairs its last node with itself.
export const merkleLevels = (leaves: Uint8Array[]): Uint8Array[][] => {
  const tree = [leaves];
  while (tree[tree.length - 1].length > 1) {
    const level = tree[tree.length - 1];
    const next: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(hash(concat(level[i], level[i + 1] ?? level[i])));
    tree.push(next);
  }
  return tree;
};

// formats.md §3: the sibling at each level from the leaf up, ceil(log2(count)) of them; the last
// node of an odd level is its own sibling.
const proofOf = (tree: Uint8Array[][], index: number): Uint8Array[] =>
  tree.slice(0, -1).map((level, depth) => {
    const at = Math.floor(index / 2 ** depth);
    return at % 2 === 0 ? (level[at + 1] ?? level[at]) : level[at - 1];
  });

// The pallet's AssetId order, which the command's arguments follow: native, then local by id.
const assetOrder = (asset: string): bigint => (asset === "native" ? -1n : BigInt(asset.slice("local:".length)));
const byAsset = (a: string, b: string): number => {
  const [x, y] = [assetOrder(a), assetOrder(b)];
  return x < y ? -1 : x > y ? 1 : 0;
};

// Each asset the account holds a leaf of in the base's ledger, and each it holds none of with a
// deposit above the base's last_ingress_nonce, refused unless the ledger's root is the chain's.
export const exitArguments = (
  base: ExitBase,
  ledger: LedgerLeaf[],
  account: string,
  logs: DepositLogs
): ExitArguments[] => {
  const encoded = ledger.map(encodeLedgerLeaf);
  const tree = merkleLevels(encoded.map(hash));
  const root = u8aToHex(tree[tree.length - 1][0] ?? new Uint8Array(32));
  if (root !== base.balance_root.toLowerCase()) {
    const message =
      `the archive's ledger of snapshot ${base.snapshot_id} has the root ${root}, ` +
      `the chain holds ${base.balance_root}: refused`;
    throw new VenueError({ kind: "malformed", message });
  }
  const mine = accountBytes(account);
  const leaves = new Map<string, number>();
  encoded.forEach((bytes, index) => {
    if (u8aEq(bytes.subarray(0, 32), mine)) leaves.set(ledger[index].asset, index);
  });
  const since = logs.filter((log) => log.entries.some(([nonce]) => nonce > base.last_ingress_nonce));
  const who = ss58(mine);
  const assets = [...new Set([...leaves.keys(), ...since.map((log) => log.asset)])].sort(byAsset);
  return assets.map((asset): ExitArguments => {
    const index = leaves.get(asset);
    const snapshot_id = base.snapshot_id;
    if (index === undefined) {
      return { account: who, asset, count: null, index: null, leaf: null, proof: null, snapshot_id };
    }
    const { free, reserved } = ledger[index];
    const leaf = { account: who, asset, free, reserved };
    const proof = proofOf(tree, index).map((node) => u8aToHex(node));
    return { account: who, asset, count: ledger.length, index, leaf, proof, snapshot_id };
  });
};

export const exitLedgerPath = (id: number): string => `snapshots/${id}/ledger.scale`;

const archiveRead = async (send: typeof fetch, url: string, path: string): Promise<Uint8Array> => {
  let response: Response;
  try {
    response = await send(url);
  } catch (error) {
    throw new VenueError({ kind: "network", message: `the archive gave no answer for ${path}: ${toastTitle(error)}` });
  }
  if (response.status === 404) {
    throw new VenueError({ kind: "not_found", status: 404, message: `the archive holds no ${path}` });
  }
  if (!response.ok) {
    const message = `the archive answered ${response.status} for ${path}`;
    throw new VenueError({ kind: "server", status: response.status, message });
  }
  try {
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw new VenueError({ kind: "network", message: `the archive lost ${path}: ${toastTitle(error)}` });
  }
};

// Ruling 76: the account's exit arguments against the chain's exit base. The ledger comes from the
// archive the chain names, or from `archive`, such as an IPFS gateway's copy; either must answer this
// page's origin, and the root check makes either safe.
export const exitProofs = async (o: {
  chain: ExitChain;
  account: string;
  archive?: string;
  fetch?: typeof fetch;
}): Promise<ExitArguments[]> => {
  const { record, archiveUrl, logs } = await o.chain(o.account);
  if (!record) {
    throw new VenueError({ kind: "not_found", message: "the chain has accepted no snapshot an exit could use" });
  }
  const id = record.summary.snapshot_id;
  if (record.governance) {
    const message = `snapshot ${id}, the highest live, is a governance recovery: the exit is closed and its tree is the way out`;
    throw new VenueError({ kind: "invalid", message });
  }
  const base = (o.archive ?? archiveUrl).trim().replace(/\/+$/, "");
  if (!/^https?:\/\/\S+$/.test(base)) {
    const named = base ? `${base}, which a browser cannot read` : "not set on chain";
    throw new VenueError({ kind: "config", message: `the archive's URL is ${named}: pass its http(s) URL` });
  }
  const path = exitLedgerPath(id);
  const bytes = await archiveRead(o.fetch ?? browserFetch, `${base}/${path}`, path);
  let ledger: LedgerLeaf[];
  try {
    ledger = decodeLedger(bytes);
  } catch (error) {
    throw new VenueError({ kind: "malformed", message: `the archive's ${path} does not decode: ${toastTitle(error)}` });
  }
  return exitArguments(record.summary, ledger, o.account, logs);
};
