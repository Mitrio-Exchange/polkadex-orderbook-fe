import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { venueConfig } from "@/config/venue";
import { skipToken, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Asset, Transaction } from "@orderbook/core/utils/orderbookService/types";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { createIndexerClient, MAX_PAGES_DEFAULT } from "@/lib/indexer/client";
import { positionOf, type Position } from "@/lib/indexer/order";
import { CollectionSourceChanged, type HistoryKind, type IndexedWithdrawal, type IndexerHealth } from "@/lib/indexer/types";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { hasSendReference, transferDate, type CheckedSend } from "./CollectionRecord";

type Resume = { after: string | null; since: Position | null; previous: string[]; deployment?: string | null };

export const withdrawnSnapshotKey = (url: string, genesis?: string | null, deployment?: string | null) =>
  ["withdrawn-snapshot-ids", url, genesis, deployment];

const noWithdrawals = new Set<string>();
export function useSnapshotWithdrawals(url: string, genesis: string, source?: IndexerHealth) {
  const known = useQuery<Set<string>>({
    queryKey: withdrawnSnapshotKey(url, source?.genesisHash, source?.deployment),
    queryFn: skipToken,
  });
  const queryClient = useQueryClient();
  const chainWithdrawalsKey = ["finalized-withdrawn-snapshots", genesis.toLowerCase(),
    venueConfig.ok && venueConfig.config.pallet, venueConfig.ok && venueConfig.config.venueId];
  const chainWithdrawals = useQuery<Set<string>>({ queryKey: chainWithdrawalsKey, queryFn: skipToken });
  const withdrawals = chainWithdrawals.data?.size
    ? new Set([...(known.data ?? []), ...chainWithdrawals.data]) : known.data ?? noWithdrawals;
  const network = {
    genesis,
    withdrawn: withdrawals,
    markWithdrawn: (id: string) => queryClient.setQueryData<Set<string>>(chainWithdrawalsKey,
      previous => new Set([...(previous ?? []), id])),
  };
  return { network, chainWithdrawalsKey };
}

export function useIndexedHistoryPages<K extends HistoryKind>(
  kind: K, url: string, genesis: string, account: string, from?: number, through?: number,
) {
  const queryClient = useQueryClient();
  const dated = kind === "trades" || kind === "orders";
  const rangeFrom = dated ? from : undefined;
  const rangeThrough = dated ? through : undefined;
  const queryKey = useMemo(() => {
    if (dated) return [kind === "orders" ? "account-order-range" : "account-trade-range", url, genesis, account, rangeFrom, rangeThrough];
    return [kind === "withdrawals" ? "account-collection-pages" : "account-deposit-pages", url, genesis, account];
  }, [dated, kind, url, genesis, account, rangeFrom, rangeThrough]);
  const list = useInfiniteQuery({
    queryKey,
    enabled: false,
    networkMode: dated ? "always" : "online",
    retry: false,
    initialPageParam: { after: null, since: null, previous: [] } as Resume,
    queryFn: async ({ pageParam, signal }) => {
      const client = createIndexerClient({ url, maxPages: 1 });
      const range = rangeFrom !== undefined && rangeThrough !== undefined ? { fromMs: rangeFrom, throughMs: rangeThrough } : undefined;
      const options = { signal, previousDeployment: pageParam.deployment, range, newestFirst: !dated };
      const page = await client.accountPages(kind, account, genesis, pageParam.after, pageParam.since, options);
      if (page.error?.kind === "deploymentChanged") throw new CollectionSourceChanged(page.error.detail);
      if (page.error) throw new Error(page.error.detail);
      if (page.rows.length && page.endCursor && pageParam.previous.includes(page.endCursor)) throw new Error("Repeated collection cursor");
      // Record the data page itself, before any separate withdrawal lookup.
      const readAt = Date.now();
      if (!range || !page.source) return { ...page, readAt, withdrawalsChecked: null };

      const complete = !page.hasMore && (page.rows.length > 0 || pageParam.after !== null);
      const result = complete ? await client.revokedSnapshots(signal, page.source) : null;
      signal.throwIfAborted();
      // Only complete list reads and individual affirmative row flags establish evidence.
      const learned = new Set(result?.ok ? result.value : []);
      for (const row of page.rows) {
        if ("revoked" in row && row.revoked) learned.add(row.snapshotId);
      }
      if (learned.size) {
        const evidenceKey = withdrawnSnapshotKey(url, page.source.genesisHash, page.source.deployment);
        queryClient.setQueryData<Set<string>>(evidenceKey, previous => new Set([...(previous ?? []), ...learned]));
      }
      return { ...page, readAt, withdrawalsChecked: result?.ok ?? null };
    },
    getNextPageParam: (last, _pages, resume): Resume | undefined => {
      if (!last.hasMore || !last.endCursor || !last.rows.length) return undefined;
      return { after: last.endCursor, since: positionOf(kind, last.rows[last.rows.length - 1]),
        deployment: last.deployment, previous: [...resume.previous, last.endCursor] };
    },
  });

  // Range reads share the manual pager's validated pages and cursor.
  const active = useRef<AbortController | null>(null);
  const [reading, setReading] = useState(false);
  const [pausedAt, setPausedAt] = useState<string | null>(null);
  useLayoutEffect(() => {
    setReading(false);
    setPausedAt(null);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [queryKey, from, through]);

  const sourceChanged = list.error instanceof CollectionSourceChanged;
  const restart = () => {
    // Reset synchronously before the first fetch. This query is enabled only by a user action.
    void queryClient.resetQueries({ queryKey, exact: true });
  };
  const readPage = () => {
    if (sourceChanged) restart();
    return !sourceChanged && list.hasNextPage ? list.fetchNextPage() : list.refetch();
  };
  const readRange = async (fromStart = false) => {
    if (active.current || list.isFetching || (!fromStart && !sourceChanged && list.data && !list.hasNextPage)) return;
    const job = new AbortController();
    if (fromStart || sourceChanged) restart();
    active.current = job;
    job.signal.addEventListener("abort", () => void queryClient.cancelQueries({ queryKey, exact: true }), { once: true });
    setReading(true);
    setPausedAt(null);
    try {
      for (let n = 0; n < MAX_PAGES_DEFAULT; n++) {
        const result = await list.fetchNextPage({ cancelRefetch: false });
        if (job.signal.aborted || result.isError || !result.hasNextPage) return;
        if (n + 1 === MAX_PAGES_DEFAULT) {
          const pages = result.data?.pages;
          setPausedAt(pages?.[pages.length - 1]?.endCursor ?? null);
        }
      }
    } finally {
      if (active.current === job) {
        active.current = null;
        setReading(false);
      }
    }
  };
  const pages = list.data?.pages;
  const paused = pausedAt !== null && !list.isError && !list.isFetching && pages?.[pages.length - 1]?.endCursor === pausedAt;
  return { list, readPage, readRange, sourceChanged, stopRange: () => active.current?.abort(), reading, paused };
}

export function transferAssetMetadata(assets: Asset[]) {
  const metadata = new Map<string, Asset | null>();
  for (const asset of assets) {
    if (!asset || !Number.isInteger(asset.decimal) || asset.decimal < 0 || asset.decimal > 255) continue;
    const previous = metadata.get(asset.id);
    metadata.set(asset.id, previous === undefined || previous?.decimal === asset.decimal ? asset : null);
  }
  return metadata;
}

export function mergeCollectedSends(recent: CheckedSend[], events: IndexedWithdrawal[], assets: Asset[]) {
  const records = new Map<string, IndexedWithdrawal>();
  const conflicts = new Set<string>();
  const confirmed = new Set<string>();
  if (!events.length) return { rows: recent, conflict: false, confirmed, maybeTwice: false };
  for (const event of events) {
    if (records.has(event.id)) conflicts.add(event.id);
    records.set(event.id, event);
  }
  const metadata = transferAssetMetadata(assets);
  const seen = new Set<string>();
  for (const row of recent) {
    if (!hasSendReference(row)) continue;
    const id = `${row.snapshot_id}-${row.index}`;
    if (seen.has(id) && records.has(id)) conflicts.add(id);
    seen.add(id);
  }
  const rows = recent.map(row => {
    if (!hasSendReference(row)) return row;
    const id = `${row.snapshot_id}-${row.index}`;
    const record = records.get(id);
    if (!record || conflicts.has(id)) return row;
    const asset = metadata.get(row.asset?.id);
    const amount = balanceText(row.amountText);
    if (!asset || record.asset !== row.asset.id || amount === null || textUnits(amount, asset.decimal)?.toString() !== record.amount) {
      conflicts.add(id);
      return row;
    }
    confirmed.add(id);
    return { ...row, status: "CLAIMED" as const, networkRecord: record, collectedAt: new Date(record.timeMs) };
  });
  for (const [id, record] of records) {
    if (seen.has(id) || conflicts.has(id)) continue;
    const asset = metadata.get(record.asset);
    rows.push({ asset: asset ?? { id: record.asset, ticker: record.asset }, status: "CLAIMED",
      amountText: asset ? unitsText(record.amount, asset.decimal) : undefined,
      networkRecord: record, collectedAt: new Date(record.timeMs) });
  }
  // The exchange lists a send without its reference until the network accepts it.
  const maybeTwice = recent.some(row => {
    const asset = metadata.get(row.asset?.id), amount = balanceText(row.amountText);
    if (hasSendReference(row) || !asset || amount === null) return false;
    const units = textUnits(amount, asset.decimal)?.toString();
    return [...records].some(([id, record]) => !seen.has(id) && record.asset === row.asset.id && record.amount === units);
  });
  const time = (row: CheckedSend) => transferDate(row)?.getTime() ?? -Infinity;
  return { rows: rows.sort((a, b) => time(b) - time(a)), conflict: conflicts.size > 0, confirmed, maybeTwice };
}

export const stillUncollected = (row: Transaction, confirmed: Set<string>) =>
  !hasSendReference(row) || !confirmed.has(`${row.snapshot_id}-${row.index}`);
