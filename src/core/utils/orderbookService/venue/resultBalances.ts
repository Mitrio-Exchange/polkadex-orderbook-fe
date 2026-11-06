import { sameAccount } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { parseBalances } from "@/venue/wire";
import { ResultBalanceError, type ResultBalances } from "@/lib/trade/resultBalances";
import { unitsText } from "./units";

export const RESULT_BALANCES_TIMEOUT_MS = 5_000;
type Asset = { id: string; ticker: string; decimal: number };

export async function readResultBalances({ read, main, orderId, assets }: {
  read: (signal: AbortSignal) => Promise<unknown>; main: string; orderId: number; assets: Asset[];
}, signal?: AbortSignal): Promise<ResultBalances> {
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || assets.length !== 2 || new Set(assets.map((a) => a.id)).size !== 2 ||
    assets.some((a) => !Number.isSafeInteger(a.decimal) || a.decimal < 0 || a.decimal > 38)) throw new ResultBalanceError("failed");
  const stop = new AbortController(); const abort = () => stop.abort(signal?.reason);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new ResultBalanceError("failed")), RESULT_BALANCES_TIMEOUT_MS);
    });
    const reply = parseBalances(await Promise.race([read(stop.signal), cancelled]), "trade result balances");
    stop.signal.throwIfAborted();
    if (!sameAccount(reply.main, main)) throw new ResultBalanceError("failed");
    if (reply.seq < orderId) throw new ResultBalanceError("behind");
    const byAsset = new Map(reply.balances.map((row) => [row.asset, row]));
    if (byAsset.size !== reply.balances.length || reply.balances.some((row) =>
      BigInt(row.free) >= (1n << 128n) || BigInt(row.reserved) >= (1n << 128n))) throw new ResultBalanceError("failed");
    // This endpoint lists the whole wallet ledger, so an absent asset is zero
    // only after its wallet, sequence and complete response have been checked.
    return { seq: reply.seq, rows: assets.map((asset) => {
      const row = byAsset.get(asset.id);
      return { assetId: asset.id, ticker: asset.ticker, decimals: asset.decimal,
        free: unitsText(row?.free ?? "0", asset.decimal), reserved: unitsText(row?.reserved ?? "0", asset.decimal) };
    }) };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof ResultBalanceError) throw error;
    throw new ResultBalanceError(error instanceof VenueError && error.kind === "locked" ? "locked" : "failed");
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
}
