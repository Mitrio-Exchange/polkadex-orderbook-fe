import type { ApiPromise } from "@polkadot/api";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { transferDeadline } from "./transferDeadline";

export type LocalDepositLimit = {
  balance: bigint;
  minimum: bigint;
  max: bigint;
  blocked: "assetFrozen" | "accountFrozen" | "inactive" | "empty" | "minimum" | null;
};
const U128_MAX = (1n << 128n) - 1n;
function option(value: unknown): Record<string, unknown> | null {
  const codec = value as { isSome?: boolean; unwrap?: () => Record<string, unknown> } | null;
  if (codec?.isSome === false) return null;
  if (codec?.isSome !== true || typeof codec.unwrap !== "function") throw new Error(L.failed);
  return codec.unwrap();
}
function units(value: unknown): bigint {
  const result = (value as { toBigInt?: () => bigint } | null)?.toBigInt?.();
  if (typeof result !== "bigint" || result < 0n || result > U128_MAX) throw new Error(L.failed);
  return result;
}

/** Pinned runtime: pallet-assets 48.1.0, Preserve, Freezer=(), Holder=().
 * This is the sender limit, not a promise that all deposit rules will pass.
 * Metadata enums are deliberate: older isFrozen layouts are not this contract.
 */
export function localDepositLimit(assetValue: unknown, accountValue: unknown): LocalDepositLimit {
  const asset = option(assetValue); const account = option(accountValue);
  if (!asset) throw new Error(L.failed);
  const status = String(asset.status);
  const accountStatus = account ? String(account.status) : "Liquid";
  if (!["Live", "Frozen", "Destroying"].includes(status) || !["Liquid", "Frozen", "Blocked"].includes(accountStatus)) throw new Error(L.failed);
  const minimum = units(asset.minBalance); const supply = units(asset.supply);
  if (minimum === 0n) throw new Error(L.failed);
  const balance = account ? units(account.balance) : 0n;
  const remaining = balance > minimum ? balance - minimum : 0n;
  const max = remaining < supply ? remaining : supply;
  const blocked: LocalDepositLimit["blocked"] = status === "Frozen" ? "assetFrozen"
    : status === "Destroying" ? "inactive" : accountStatus !== "Liquid" ? "accountFrozen"
    : balance === 0n ? "empty" : max === 0n ? "minimum" : null;
  return { balance, minimum, max: blocked ? 0n : max, blocked };
}

/** Both storage records must describe one block, not two independently moving heads. */
export async function readLocalDepositLimit(api: ApiPromise, main: string, id: string, signal?: AbortSignal): Promise<LocalDepositLimit> {
  try {
    if (!main.trim() || !/^local:(0|[1-9]\d{0,38})$/.test(id)) throw new Error(L.failed);
    const assetId = BigInt(id.slice(6));
    if (assetId > U128_MAX) throw new Error(L.failed);
    return await transferDeadline(async stop => {
      const hash = await api.rpc.chain.getFinalizedHead();
      stop.throwIfAborted();
      const at = await api.at(hash);
      stop.throwIfAborted();
      const [asset, account] = await Promise.all([at.query.assets.asset(assetId), at.query.assets.account(assetId, main)]);
      stop.throwIfAborted();
      return localDepositLimit(asset, account);
    }, 10_000, signal);
  } catch {
    signal?.throwIfAborted();
    throw new Error(L.failed);
  }
}
