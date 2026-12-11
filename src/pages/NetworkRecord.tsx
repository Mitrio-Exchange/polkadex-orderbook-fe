import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { venueConfig } from "@/config/venue";
import { HISTORY as T } from "@/copy/history";
import { readTransferRecord } from "@/lib/indexer/transferRecord";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { recordTarget } from "@/lib/routes/transferRecord";
import { Button, Card } from "@/ui";

export function NetworkRecord() {
  const { genesis, venue, pallet, kind, height, id } = useParams();
  const config = venueConfig.ok ? venueConfig.config : null;
  const target = config && config.genesisHash.toLowerCase() === genesis?.toLowerCase() &&
    String(config.venueId) === venue && config.pallet === pallet ? recordTarget(kind, height, id) : null;
  const read = useQuery({ queryKey: ["finalized-transfer", config?.rpcUrl, genesis, venue, pallet, kind, height, id],
    enabled: !!config && !!target, retry: false, networkMode: "always",
    queryFn: ({ signal }) => readTransferRecord(config!, target!, signal) });
  const row = read.data;
  return <section className="mx-auto w-full max-w-xl p-4">
    <Card className="p-5 flex flex-col gap-4 [overflow-wrap:anywhere]">
      <h1 className="text-xl font-bold">{T.snapshotEvidence}</h1>
      {!target ? <p role="alert">{T.invalidRecordLink}</p>
        : read.isError ? <><p role="alert">{T.recordReadFailed}</p>
          <Button variant="secondary" disabled={read.isFetching} onClick={() => void read.refetch()}>{T.retryRecord}</Button></>
        : !row ? <p role="status">{T.readingRecord}</p>
        : <dl className="grid gap-x-3 text-sm [&_dt]:mt-2 [&_dt]:text-muted sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-2 sm:[&_dt]:mt-0">
          <dt>{T.recordType}</dt><dd>{kind === "deposit" ? T.recordDeposit : T.recordCollection}</dd>
          {row.destination && <><dt>{T.recordDestination}</dt><dd>{T.payout[row.destination]}</dd></>}
          <dt>{T.dateColumn}</dt><dd>{T.utcTime(new Date(row.timeMs).toISOString())}</dd>
          <dt>{T.recordHeight}</dt><dd>{row.height}</dd>
          <dt>{T.recordBlockHash}</dt><dd>{row.hash}</dd>
          <dt>{T.depositEvent}</dt><dd>{row.height}-{row.eventIndex}</dd>
          <dt>{kind === "withdrawal" ? T.recordSendAccount : T.recordAccount}</dt><dd>{row.account}</dd>
          <dt>{T.recordAsset}</dt><dd>{row.asset}</dd>
          <dt>{T.unitsColumn}</dt><dd>{row.units}</dd>
          {row.nonce !== null && <><dt>{T.depositReference}</dt><dd>{row.nonce}</dd></>}
          {row.snapshot !== null && <><dt>{T.recordSnapshot}</dt><dd>{row.snapshot}</dd>
            <dt>{T.recordLeaf}</dt><dd>{row.leaf}</dd></>}
          {row.extrinsicHash && <><dt>{T.collectionTransaction}</dt><dd>{row.extrinsicHash}</dd></>}
        </dl>}
      <Link className="text-accent-2 underline" to={historyLink(kind === "withdrawal" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits)}>{T.backToTransfers}</Link>
    </Card>
  </section>;
}
