import type { DispatchError } from "@polkadot/types/interfaces";
import type { ISubmittableResult, Registry } from "@polkadot/types/types";
import { sameAccount } from "@/venue/codec";
import type { DepositRefusal, TransferOutcome } from "@/lib/wallet/transferProgress";
import { palletKey, type Extrinsic } from "./chain";

type Target = { main: string; assetId: string; units: string; pallet: string };
const hashLike = (value: string) => /^0x[0-9a-f]{64}$/i.test(value);

export function depositEventNonce(data: ArrayLike<{ toString(): string }>, target: Pick<Target, "main" | "assetId" | "units">): string | null {
  if (data.length !== 4 || !sameAccount(data[0].toString(), target.main)) return null;
  const asset = data[1] as unknown as { type: string; value: { toString(): string } };
  const id = asset.type === "Native" ? "native" : asset.type === "Local" ? `local:${asset.value.toString()}` : null;
  const nonce = data[3].toString();
  if (id !== target.assetId || data[2].toString() !== target.units ||
    !/^[1-9][0-9]{0,19}$/.test(nonce) || BigInt(nonce) >= (1n << 64n)) return null;
  return nonce;
}

// The pallet's own names for a deposit it refused (venue pallet, deposit).
const REFUSALS: Record<string, DepositRefusal> = {
  HaltedError: "halted", CapExceeded: "full", TooManyPendingDeposits: "waiting", AssetNotEnabled: "closed",
};
const refusalOf = (error: DispatchError | undefined, pallet: string, registry?: Registry): { why?: DepositRefusal } => {
  try {
    if (!error?.isModule || !registry) return {};
    const { section, name } = registry.findMetaError(error.asModule);
    return section === palletKey(pallet) && Object.prototype.hasOwnProperty.call(REFUSALS, name) ? { why: REFUSALS[name] } : {};
  } catch { return {}; } // The refusal stays definite when its name cannot be read.
};

export function depositReceipt(result: ISubmittableResult, hash: string, target: Target, registry?: Registry): TransferOutcome {
  const unknown: TransferOutcome = { state: "unknown", hash };
  try {
    const index = result.txIndex;
    if (!hashLike(hash) || result.txHash.toHex().toLowerCase() !== hash.toLowerCase() ||
      !Number.isSafeInteger(index) || index! < 0) return unknown;
    const blockHash = result.status.asFinalized.toHex();
    if (!hashLike(blockHash)) return unknown;
    const events = result.events.filter(r => r.phase.isApplyExtrinsic && r.phase.asApplyExtrinsic.toString() === String(index));
    const passes = events.filter(r => r.event.section === "system" && r.event.method === "ExtrinsicSuccess");
    const failures = events.filter(r => r.event.section === "system" && r.event.method === "ExtrinsicFailed");
    const deposits = events.filter(r => r.event.section === palletKey(target.pallet) && r.event.method === "Deposited");
    if (failures.length === 1 && passes.length === 0 && deposits.length === 0) return { state: "failed", hash, // A receipt read from a block has the reason in its event only.
      ...refusalOf(result.dispatchError ?? failures[0].event.data?.[0] as DispatchError | undefined, target.pallet, registry) };
    if (result.dispatchError || failures.length || passes.length !== 1 || deposits.length !== 1) return unknown;
    const data = deposits[0].event.data;
    const nonce = depositEventNonce(data, target);
    if (nonce === null) return unknown;
    return { state: "finalized", hash, blockHash, ingressNonce: nonce };
  } catch { return unknown; } // Missing evidence cannot establish completion.
}

/** Send once; only an exact finalized event establishes the deposit's identity. */
export const sendDeposit = (signed: Extrinsic, target: Target): Promise<TransferOutcome> => new Promise(resolve => {
  const hash = signed.hash.toHex();
  let finished = false; let unsubscribe: (() => void) | undefined;
  const close = (stop: () => void) => { try { stop(); } catch { /* Keep an observed receipt if socket cleanup fails. */ } };
  const finish = (outcome: TransferOutcome) => {
    if (finished) return;
    finished = true; clearTimeout(timer); resolve(outcome);
    if (unsubscribe) close(unsubscribe);
  };
  const unknown = () => finish({ state: "unknown", hash });
  const timer = setTimeout(unknown, 45_000);
  try {
    signed.send(result => {
      try {
        const { status } = result;
        if (status.isFinalized) finish(depositReceipt(result, hash, target, signed.registry));
        else if (status.isInvalid || status.isDropped || status.isUsurped || status.isFinalityTimeout) unknown();
      } catch { unknown(); }
    }).then(stop => { if (finished) close(stop); else unsubscribe = stop; }).catch(unknown);
  } catch { unknown(); }
});
