import type { ISubmittableResult } from "@polkadot/types/types";
import { sameAccount } from "@/venue/codec";
import { palletKey } from "@/venue/chain";
import { depositHash } from "@/lib/wallet/depositHistory";
import type { Extrinsic } from "./chain";

type Target = { account: string; asset: string; snapshot_id: number; pallet: string };
export type ExitResult = { state: "unknown" | "failed"; hash: string } | { state: "paid"; hash: string; block: string; units: string };

function receipt(result: ISubmittableResult, hash: string, target: Target): ExitResult {
  const unknown = { state: "unknown" as const, hash };
  const index = result.txIndex;
  const block = result.status.asFinalized.toHex();
  if (!depositHash(hash) || !depositHash(block) || result.txHash.toHex().toLowerCase() !== hash.toLowerCase() ||
      !Number.isSafeInteger(index) || index! < 0) return unknown;
  const events = result.events.filter(r => r.phase.isApplyExtrinsic && String(r.phase.asApplyExtrinsic) === String(index)).map(r => r.event);
  const count = (method: string) => events.filter(e => e.section === "system" && e.method === method).length;
  const paid = events.filter(e => e.section === palletKey(target.pallet) && e.method === "Exited");
  if (count("ExtrinsicFailed") === 1 && !count("ExtrinsicSuccess") && !paid.length) return { state: "failed", hash };
  if (result.dispatchError || count("ExtrinsicFailed") || count("ExtrinsicSuccess") !== 1 || paid.length !== 1) return unknown;
  const data = paid[0].data;
  if (data.length !== 4 || !sameAccount(String(data[0]), target.account) || String(data[3]) !== String(target.snapshot_id)) return unknown;
  const asset = data[1] as unknown as { type: string; value: unknown };
  const id = asset.type === "Native" ? "native" : asset.type === "Local" ? `local:${asset.value}` : null;
  const units = String(data[2]);
  return id === target.asset && /^[1-9]\d{0,38}$/.test(units) && BigInt(units) < (1n << 128n)
    ? { state: "paid", hash, units, block } : unknown;
}

/** After dispatch even a lost subscription is an unknown outcome. Never resend here. */
export function observeExit(signed: Extrinsic, target: Target): Promise<ExitResult> {
  const hash = signed.hash.toHex();
  const unknown = { state: "unknown" as const, hash };
  return new Promise(resolve => {
    let finished = false;
    let unsubscribe: (() => void) | undefined;
    const finish = (result: ExitResult) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve(result);
      unsubscribe?.();
    };
    const timer = setTimeout(() => finish(unknown), 45_000);
    try {
      signed.send(result => {
        try {
          const status = result.status;
          if (status.isFinalized) finish(receipt(result, hash, target));
          else if (status.isDropped || status.isInvalid || status.isUsurped || status.isFinalityTimeout) finish(unknown);
        } catch { finish(unknown); }
      }).then(stop => { if (finished) stop(); else unsubscribe = stop; }).catch(() => finish(unknown));
    } catch { finish(unknown); }
  });
}
