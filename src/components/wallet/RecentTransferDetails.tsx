import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";

export const transferPageHeaders = [H.indexReadColumn, H.lastPageHeight, H.lastPageTarget, H.lastPageGap];

type Props = {
  items: readonly { timestamp?: Date }[];
  tab: "deposits" | "withdrawals";
  range: { dateFrom: Date; dateTo: Date };
  account: string;
  genesis: string;
  checkedAt: number;
  indexGap: string;
};

export function RecentTransferDetails({ items, tab, range, account, genesis, checkedAt, indexGap }: Props) {
  const { dateFrom, dateTo } = range;
  if (!(dateFrom <= dateTo)) return null;
  let earliest = Infinity;
  let latest = -Infinity;
  let hasUndated = false;
  // Use the recent read itself. An index page can add dates to otherwise undated transfers.
  for (const { timestamp } of items) {
    if (!(timestamp instanceof Date) || !Number.isFinite(timestamp.getTime())) {
      hasUndated = true;
      continue;
    }
    if (timestamp >= dateFrom && timestamp <= dateTo) return null;
    earliest = Math.min(earliest, timestamp.getTime());
    latest = Math.max(latest, timestamp.getTime());
  }
  const list = H[tab];
  const coverage = [H.coverage[tab], hasUndated && H.undatedOmitted, indexGap, H.fullUnknown].filter(Boolean).join(" ");
  const row = [list, account, genesis, dateFrom.toISOString(), dateTo.toISOString(), 0, null,
    new Date(checkedAt).toISOString(), Number.isFinite(earliest) ? new Date(earliest).toISOString() : null,
    Number.isFinite(latest) ? new Date(latest).toISOString() : null, null, null, null, null, coverage];

  return <div className="space-y-2 px-4 py-2">
    <div className="text-sm text-muted"><p>{H.noRecentTransfersInRange}</p><p>{H.fullUnknown}</p></div>
    <ExportCsvButton label={H.saveRecentDetails} filenameLabel={list} rows={[row]} toRow={cells => cells}
      headers={[H.transferList, H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd, H.recentMatches,
        H.matchingTransfers, H.lastReadColumn, H.earliestRead, H.latestRead, ...transferPageHeaders, H.coverageColumn]} />
  </div>;
}
