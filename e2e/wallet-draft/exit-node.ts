// Only the browser-test build replaces the settlement RPC with this fixture.
// The page, wallet selection, proof builder, fee review and receipt reader are real.
import vector from "../../src/venue/fixtures/exit-proof-vectors.json";
import { TypeRegistry } from "@polkadot/types";

export const RECOVERY_NODE_TIMEOUT = 15_000;
const registry = new TypeRegistry();
registry.register({ ExitAsset: { _enum: { Native: "Null", Local: "u128" } } });
const make = (name: string, value: unknown) => registry.createType(name, value);
const who = vector.exits[0].account;
const id = vector.snapshot_id;
const hash = make("Hash", "0x" + "12".repeat(32));
const head = make("Hash", "0x" + "34".repeat(32));
const native = make("ExitAsset", "Native");
const record = { kind: "Operator", status: "Accepted", slowLaneOpensAt: 6,
  summary: { snapshotId: id, balanceRoot: vector.balance_root, lastIngressNonce: vector.last_ingress_nonce } };
const query = {
  halted: () => make("bool", true),
  haltedSince: () => make("Option<u32>", 1),
  highestLive: () => make("u64", id),
  snapshots: () => ({ toJSON: () => record }),
  openDisputes: () => make("u32", 0),
  venueEndpoints: () => ({ toJSON: () => ({ archiveUrl: "" }) }),
  allowlist: { entries: () => [[{ args: [native] }, {}]] },
  depositLog: () => make("Vec<(u64,u128)>", [[12, 70]]),
  exited: async () => ({ toJSON: () => null }),
};
const at = { consts: { settlement: { venueId: make("u32", 1), exitDelay: make("u32", 3) } },
  query: { settlement: query, system: { number: async () => make("u32", 12) } } };

type FixtureSigner = { signPayload: () => Promise<void> };
function exit(snapshot: number, account: string, asset: object, proof: {proof: string[]}) {
  const expected = vector.exits[0].arguments[0];
  if (snapshot !== id || account !== who || !("Native" in asset) ||
      JSON.stringify(proof.proof) !== JSON.stringify(expected.proof)) throw Error("Unexpected exit arguments");
  return {
    paymentInfo: async () => ({ partialFee: make("u128", 30) }),
    signAsync: async (address: string, { signer }: {signer: FixtureSigner}) => {
      if (address !== who) throw Error("Wrong signing wallet");
      await signer.signPayload();
      return { hash, send: async (observe: (update: object) => void) => {
        const phase = make("Phase", { ApplyExtrinsic: 2 });
        const events = [
          { phase, event: { section: "system", method: "ExtrinsicSuccess", data: [] } },
          { phase, event: { section: "settlement", method: "Exited",
            data: [make("AccountId", who), native, make("u128", 935070), make("u64", id)] } },
        ];
        const update = (final: boolean) => observe({ txHash: hash, txIndex: 2, events,
          status: { isFinalized: final, asFinalized: head } });
        const finalize = () => update(true);
        window.addEventListener("fixture-finalized", finalize, { once: true });
        update(false);
        document.documentElement.dataset.fixtureIncluded = "true";
        return () => window.removeEventListener("fixture-finalized", finalize);
      } };
    },
  };
}
export function connectRecoveryNode() {
  const api = { genesisHash: make("Hash", import.meta.env.VITE_VENUE_GENESIS_HASH), isReady: Promise.resolve(),
    at: async () => at, rpc: { chain: { getFinalizedHead: async () => head } }, tx: { settlement: { exit } } };
  return { ready: Promise.resolve(api), disconnect: async () => undefined };
}
