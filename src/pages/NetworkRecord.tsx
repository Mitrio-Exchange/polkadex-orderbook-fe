import { useId, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { venueConfig } from "@/config/venue";
import { HISTORY as T } from "@/copy/history";
import { readTransferRecord } from "@/lib/indexer/transferRecord";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { recordClaim, recordTarget } from "@/lib/routes/transferRecord";
import { Button, Card } from "@/ui";

export function NetworkRecord() {
  // A link to a different transfer starts with its own retry and focus state.
  const { pathname, search } = useLocation();
  return <TransferRecord key={pathname + search} />;
}

function TransferRecord() {
  const { genesis, venue, pallet, kind, height, id } = useParams();
  const config = venueConfig.ok ? venueConfig.config : null;
  const claim = recordClaim(useSearchParams()[0]);
  const target = claim !== null && config && config.genesisHash.toLowerCase() === genesis?.toLowerCase() &&
    String(config.venueId) === venue && config.pallet === pallet ? recordTarget(kind, height, id) : null;
  const read = useQuery({ queryKey: ["finalized-transfer", config?.rpcUrl, genesis, venue, pallet, kind, height, id],
    enabled: !!config && !!target, retry: false, networkMode: "always",
    queryFn: ({ signal }) => readTransferRecord(config!, target!, signal) });
  const row = read.data;
  const differs = !!row && !!claim && (row.account !== claim.account || row.asset !== claim.asset || row.units !== claim.amount);
  const noticeId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const followRetry = useRef(false);
  const [retrying, setRetrying] = useState(false);
  useLayoutEffect(() => {
    if (!retrying || read.isFetching) return;
    if (read.isSuccess && followRetry.current) heading.current?.focus();
    followRetry.current = false;
    setRetrying(false);
  }, [retrying, read.isFetching, read.isSuccess]);
  return <section className="mx-auto w-full max-w-xl p-4">
    <Card className="p-5 flex flex-col gap-4 [overflow-wrap:anywhere]">
      <h1 ref={heading} tabIndex={-1} className="text-xl font-bold">{T.snapshotEvidence}</h1>
      {!target ? <p id={noticeId} role="alert">{T.invalidRecordLink}</p>
        : read.isError || (retrying && read.isFetching) ? <>
          <p id={noticeId} role={read.isFetching ? "status" : "alert"}>
            {read.isFetching ? T.readingRecord : T.recordReadFailed}
          </p>
          <Button variant="secondary" className="min-h-[44px] aria-disabled:opacity-50"
            aria-describedby={noticeId} aria-disabled={read.isFetching || undefined}
            onBlur={() => { followRetry.current = false; }}
            onClick={event => {
              if (read.isFetching) return;
              followRetry.current = event.detail === 0 && document.activeElement === event.currentTarget;
              setRetrying(true);
              void read.refetch();
            }}>{T.retryRecord}</Button>
        </>
        : !row ? <p role="status">{T.readingRecord}</p>
        : differs ? <p role="alert">{T.recordDiffers}</p>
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
      <Link className="flex min-h-[44px] items-center text-text underline trade-focus" aria-describedby={!target ? noticeId : undefined}
        to={historyLink(kind === "withdrawal" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits)}>{T.backToTransfers}</Link>
    </Card>
  </section>;
}
