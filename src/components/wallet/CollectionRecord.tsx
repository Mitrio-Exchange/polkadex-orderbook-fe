import { TransferRecordLink } from "@/components/wallet/TransferRecordLink";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import type { Transaction } from "@orderbook/core/utils/orderbookService/types";
import { textUnits } from "@orderbook/core/utils/orderbookService/venue/units";
import type { IndexedDeposit, IndexedWithdrawal, Result } from "@/lib/indexer/types";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { transferStatusKind } from "@/lib/wallet/transferStatus";
import { HISTORY } from "@/copy/history";
import { createIndexerClient, type CollectionTarget } from "@/lib/indexer/client";
import { Button } from "@/ui";

type CollectionQuery = UseQueryResult<Result<IndexedWithdrawal | null>>;
export type CheckedSend = Pick<Transaction, "snapshot_id" | "index" | "amountText" | "ingressNonce" | "logReadBlock"> & {
  status?: Transaction["status"];
  depositRecord?: IndexedDeposit;
  asset: { id: string; ticker: string };
  timestamp?: Date;
  amount?: number;
  collection?: CollectionQuery;
  collectedAt?: Date;
  sourceIndex?: number;
  networkRecord?: IndexedWithdrawal;
};

export function transferDate(row: CheckedSend): Date | undefined {
  return row.timestamp instanceof Date && Number.isFinite(row.timestamp.getTime()) ? row.timestamp : row.collectedAt;
}

type Leaf = Pick<Transaction, "snapshot_id" | "index">;
export function hasSendReference(row: Leaf): row is Required<Leaf> {
  return row.snapshot_id !== undefined && Number.isSafeInteger(row.snapshot_id) && row.snapshot_id >= 0 &&
    row.index !== undefined && Number.isSafeInteger(row.index) && row.index >= 0;
}

export function useCheckedSends(items: Transaction[], url: string, genesis: string, account: string): CheckedSend[] {
  const targets = new Map<string, CollectionTarget>();
  const keys = items.map(row => {
    const { asset } = row;
    if (transferStatusKind(row.status, "withdrawal") !== "collected" ||
        !hasSendReference(row) ||
        typeof asset?.id !== "string" || !Number.isInteger(asset.decimal) || asset.decimal < 0 || asset.decimal > 255) return null;
    const exact = balanceText(row.amountText);
    const units = exact === null ? null : textUnits(exact, asset.decimal);
    if (units === null) return null;
    const target = { genesis, account, snapshotId: row.snapshot_id, index: row.index, asset: asset.id, amount: units.toString() };
    const key = JSON.stringify(target);
    targets.set(key, target);
    return key;
  });
  const results = useQueries({ queries: Array.from(targets.values(), target => ({
    queryKey: ["withdrawal-collection-record", url, target],
    queryFn: ({ signal }: { signal: AbortSignal }) => createIndexerClient({ url }).collectionRecord(target, signal),
    enabled: false,
    retry: false,
  })) });
  const byKey = new Map(Array.from(targets.keys(), (key, i) => [key, results[i]]));
  const rows = items.map((row, i) => {
    const key = keys[i];
    const collection = key === null ? undefined : byKey.get(key);
    const record = !collection?.isError && collection?.data?.ok ? collection.data.value : null;
    const collectedAt = record ? new Date(record.timeMs) : undefined;
    return { ...row, collection, collectedAt, sourceIndex: i };
  });
  const time = (row: CheckedSend) => transferDate(row)?.getTime() ?? -Infinity;
  return rows.sort((a, b) => time(b) - time(a));
}

export function CollectionRecord({ query }: { query: CollectionQuery }) {
  const result = query.data;
  const record = !query.isError && result?.ok ? result.value : null;
  return <span className="mt-1 block text-xs">
    <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>
      {query.isFetching ? HISTORY.checkingCollection : HISTORY.checkCollection}
    </Button>
    <span role="status" className="block text-muted">
      {!query.isFetching && (query.isError || result?.ok === false) && HISTORY.collectionFailed}
      {!query.isFetching && !query.isError && result?.ok && !record && HISTORY.collectionMissing}
      {record && <CollectionDetails record={record} />}
    </span>
  </span>;
}

export function CollectionDetails({ record }: { record: IndexedWithdrawal }) {
  const date = new Date(record.timeMs).toISOString();
  return <span className="block text-xs text-muted">
    <TransferRecordLink kind="withdrawal" record={record} />
    <span>{HISTORY.collectedAt}</span>{" "}<time dateTime={date}>{HISTORY.utcTime(date)}</time>
    <span className="block">{HISTORY.collectionBlock(record.blockNumber)}</span>
    {record.extrinsicHash && <span className="block break-all">{HISTORY.collectionTransaction} <span>{record.extrinsicHash}</span></span>}
  </span>;
}
