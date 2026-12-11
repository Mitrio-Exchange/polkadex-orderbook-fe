import { useInfiniteQuery } from "@tanstack/react-query";
import type { Asset, Transaction } from "@orderbook/core/utils/orderbookService/types";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { createIndexerClient } from "@/lib/indexer/client";
import { positionOf, type Position } from "@/lib/indexer/order";
import type { IndexedWithdrawal } from "@/lib/indexer/types";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { hasSendReference, transferDate, type CheckedSend } from "./CollectionRecord";

type Resume = { after: string | null; since: Position | null; previous: string[] };

export function useCollectedSends(url: string, genesis: string, account: string) {
  return useInfiniteQuery({
    queryKey: ["account-collection-pages", url, genesis, account],
    enabled: false,
    retry: false,
    initialPageParam: { after: null, since: null, previous: [] } as Resume,
    queryFn: async ({ pageParam, signal }) => {
      const client = createIndexerClient({ url, maxPages: 1 });
      const page = await client.collectionPages(account, genesis, pageParam.after, pageParam.since, signal);
      if (page.error) throw new Error(page.error.detail);
      if (page.rows.length && page.endCursor && pageParam.previous.includes(page.endCursor)) throw new Error("Repeated collection cursor");
      return page;
    },
    getNextPageParam: (last, _pages, resume): Resume | undefined => {
      if (!last.hasMore || !last.endCursor || !last.rows.length) return undefined;
      return { after: last.endCursor, since: positionOf("withdrawals", last.rows[last.rows.length - 1]),
        previous: [...resume.previous, last.endCursor] };
    },
  });
}

export function mergeCollectedSends(recent: CheckedSend[], events: IndexedWithdrawal[], assets: Asset[]) {
  const records = new Map<string, IndexedWithdrawal>();
  const conflicts = new Set<string>();
  const confirmed = new Set<string>();
  if (!events.length) return { rows: recent, conflict: false, confirmed };
  for (const event of events) {
    if (records.has(event.id)) conflicts.add(event.id);
    records.set(event.id, event);
  }
  const metadata = new Map<string, Asset | null>();
  for (const asset of assets) {
    if (!asset || !Number.isInteger(asset.decimal) || asset.decimal < 0 || asset.decimal > 255) continue;
    const previous = metadata.get(asset.id);
    metadata.set(asset.id, previous === undefined || previous?.decimal === asset.decimal ? asset : null);
  }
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
  const time = (row: CheckedSend) => transferDate(row)?.getTime() ?? -Infinity;
  return { rows: rows.sort((a, b) => time(b) - time(a)), conflict: conflicts.size > 0, confirmed };
}

export const stillUncollected = (row: Transaction, confirmed: Set<string>) =>
  !hasSendReference(row) || !confirmed.has(`${row.snapshot_id}-${row.index}`);
