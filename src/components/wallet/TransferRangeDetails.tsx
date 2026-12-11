import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { transferPageHeaders } from "./RecentTransferDetails";

export type TransferPageRead = { readAt?: number; height: string; target: string; gap: bigint };
export type TransferReportScope = { account: string; genesis: string; indexOnly: boolean };

export function transferPageCells(page?: TransferPageRead | null) {
  return [page?.readAt === undefined ? undefined : new Date(page.readAt).toISOString(),
    page?.height, page?.target, page?.gap.toString()];
}

type Props = {
  scope: TransferReportScope;
  tab: "deposits" | "withdrawals";
  range: { dateFrom: Date; dateTo: Date };
  pageRead?: TransferPageRead | null;
  checkedAt?: number;
  coverage?: string;
  hasUndated: boolean;
};

// Called after all index pages were read and no dated rows matched the range.
export function TransferRangeDetails({ scope, tab, range, pageRead, checkedAt, coverage, hasUndated }: Props) {
  if (!(range.dateFrom <= range.dateTo)) return null;
  const { indexOnly } = scope;
  const countText = indexOnly ? H.noIndexTransfersInRange : H.noMatchingTransfers;
  const recentTime = indexOnly || checkedAt === undefined ? undefined : new Date(checkedAt).toISOString();
  const indexCoverage = tab === "deposits" ? H.allDepositPages : H.allCollectionPages;
  const description = [indexOnly ? indexCoverage : coverage, indexOnly && H.indexOnly, hasUndated && H.undatedOmitted,
    indexOnly && H.fullUnknown].filter(Boolean).join(" ");
  const row = [H[tab], scope.account, scope.genesis, range.dateFrom.toISOString(), range.dateTo.toISOString(),
    indexOnly ? null : 0, description, recentTime, ...transferPageCells(pageRead), ...(indexOnly ? [0] : [])];
  return <>
    <p className="text-sm text-muted">{countText}</p>
    {indexOnly && <p className="text-sm text-muted">{H.fullUnknown}</p>}
    {pageRead?.readAt === undefined || (!indexOnly && recentTime === undefined)
      ? <p className="text-sm text-muted">{H.missingRangeTime}</p>
      : <ExportCsvButton rows={[row]} label={indexOnly ? H.saveIndexDetails : H.saveRangeDetails} filenameLabel={H[tab]}
          headers={[H.transferList, H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd,
            H.matchingTransfers, H.coverageColumn, H.lastReadColumn, ...transferPageHeaders, ...(indexOnly ? [H.indexMatches] : [])]}
          toRow={cells => cells} />}
  </>;
}
