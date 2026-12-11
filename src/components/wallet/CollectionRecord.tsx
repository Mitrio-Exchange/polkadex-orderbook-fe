import { useQuery } from "@tanstack/react-query";
import { HISTORY } from "@/copy/history";
import { createIndexerClient, type CollectionTarget } from "@/lib/indexer/client";
import { Button } from "@/ui";

export function CollectionRecord({ url, target }: { url: string; target: CollectionTarget }) {
  const query = useQuery({
    queryKey: ["withdrawal-collection-record", url, target],
    queryFn: ({ signal }) => createIndexerClient({ url }).collectionRecord(target, signal),
    enabled: false,
    retry: false,
  });
  const result = query.data;
  const record = !query.isError && result?.ok ? result.value : null;
  const date = record && new Date(record.timeMs).toISOString();
  return <span className="mt-1 block text-xs">
    <Button size="sm" variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>
      {query.isFetching ? HISTORY.checkingCollection : HISTORY.checkCollection}
    </Button>
    <span role="status" className="block text-muted">
      {!query.isFetching && (query.isError || result?.ok === false) && HISTORY.collectionFailed}
      {!query.isFetching && !query.isError && result?.ok && !record && HISTORY.collectionMissing}
      {!query.isFetching && record && date && <>
        <span>{HISTORY.collectedAt}</span>{" "}<time dateTime={date}>{HISTORY.utcTime(date)}</time>
        <span className="block">{HISTORY.collectionBlock(record.blockNumber)}</span>
        {record.extrinsicHash && <span className="block break-all">{HISTORY.collectionTransaction} <span>{record.extrinsicHash}</span></span>}
      </>}
    </span>
  </span>;
}
