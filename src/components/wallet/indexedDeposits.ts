import { useQueries } from "@tanstack/react-query";
import type { Asset, Transaction } from "@orderbook/core/utils/orderbookService/types";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import type { IndexedDeposit } from "@/lib/indexer/types";
import { readIndexedDepositNonce } from "@/lib/indexer/depositEvent";
import { depositInteger } from "@/lib/wallet/depositHistory";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { transferAssetMetadata } from "./collectedSends";
import { transferDate, type CheckedSend } from "./CollectionRecord";

export function useIndexedDeposits(items: Transaction[], events: IndexedDeposit[], assets: Asset[], url: string,
  config: Parameters<typeof readIndexedDepositNonce>[0], account: string) {
  const metadata = transferAssetMetadata([...assets, ...items.map(r => r.asset)]);
  const rows: CheckedSend[] = items.map((row, sourceIndex) => ({ ...row, sourceIndex }));
  const recent = items.map((row, index) => {
    const amount = balanceText(row.amountText);
    const asset = metadata.get(row.asset?.id);
    return { index, asset: row.asset?.id, units: asset && amount !== null ? textUnits(amount, asset.decimal)?.toString() : undefined,
      nonce: depositInteger(row.ingressNonce) && row.ingressNonce !== "0" ? row.ingressNonce : undefined };
  });
  const byId = new Map<string, IndexedDeposit>();
  const duplicates = new Set<string>();
  for (const event of events) {
    if (byId.has(event.id)) duplicates.add(event.id);
    byId.set(event.id, event);
  }
  const entries = Array.from(byId.values()).filter(e => !duplicates.has(e.id)).map(event => ({
    event, candidates: recent.filter(r => (!r.asset || r.asset === event.asset) && (r.units === undefined || r.units === event.amount)),
  }));
  const overlaps = entries.filter(e => e.candidates.length);
  const proofs = useQueries({ queries: overlaps.map(({ event }) => ({
    queryKey: ["indexed-deposit-nonce", url, config.genesisHash, config.rpcUrl, config.venueId, config.pallet, account, event],
    enabled: false, retry: false,
    queryFn: ({ signal }: { signal: AbortSignal }) => readIndexedDepositNonce(config, event, signal),
  })) });
  const proofById = new Map(overlaps.map(({ event }, i) => [event.id, proofs[i]]));
  const seen = new Set<string>(), conflictingNonces = new Set<string>();
  for (const proof of proofs) {
    if (!proof.data || proof.isError) continue;
    if (seen.has(proof.data)) conflictingNonces.add(proof.data);
    seen.add(proof.data);
  }
  const checks = [];
  let unresolved = duplicates.size > 0;
  for (const { event, candidates } of entries) {
    const proof = proofById.get(event.id);
    const nonce = proof?.isError ? undefined : proof?.data;
    const timestamp = new Date(event.timeMs);
    if (candidates.length) {
      if (!nonce && proof) {
        checks.push({ id: event.id, proof });
        unresolved = true;
        continue;
      }
      // Amount is only a reason to check. Only a unique exact sequence can join the two sources.
      const matches = recent.filter(r => r.nonce === nonce);
      if (nonce && !conflictingNonces.has(nonce) && matches.length === 1 && matches[0].asset === event.asset && matches[0].units === event.amount) {
        const i = matches[0].index;
        rows[i] = { ...rows[i], depositRecord: event, timestamp };
        continue;
      }
      if (!nonce || conflictingNonces.has(nonce) || matches.length || candidates.some(r => r.nonce === undefined)) {
        unresolved = true;
        continue;
      }
    }
    const asset = metadata.get(event.asset);
    rows.push({ depositRecord: event, timestamp, ingressNonce: nonce, asset: asset ?? { id: event.asset, ticker: event.asset },
      amountText: asset ? unitsText(event.amount, asset.decimal) : undefined });
  }
  const time = (row: CheckedSend) => transferDate(row)?.getTime() ?? -Infinity;
  return { rows: rows.sort((a,b) => time(b) - time(a)), checks, unresolved };
}
