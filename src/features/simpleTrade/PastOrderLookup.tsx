import { useId, useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IndexedHistoryFields } from "@/components/wallet/IndexedHistoryList";
import { archivedOrderFields, orderFileSourceFields, OrderRecordPicker, checkedFile,
  useEarlierOrderFile, compareEarlierOrder, type CheckedFile } from "@/components/wallet/OrderFileDetails";
import { checkedOrder, orderFields } from "@/components/wallet/IndexedOrderList";
import { TradeSnapshotReads, type TradeSnapshotScope } from "@/components/wallet/IndexedTradeList";
import { useSnapshotWithdrawals, withdrawnSnapshotKey } from "@/components/wallet/collectedSends";
import { venueConfig } from "@/config/venue";
import { HISTORY as H } from "@/copy/history";
import { WAITING_TRADES as W } from "@/copy/waitingTrades";
import { historyHeight } from "@/lib/account/removalHistory";
import { createIndexerClient } from "@/lib/indexer/client";
import { blocksBehindTarget } from "@/lib/indexer/coverage";
import { snapshotKey } from "@/lib/indexer/tradeFile";
import type { ArchivedOrder } from "@/lib/indexer/orderEvidence";
import type { IndexedOrder, IndexerHealth } from "@/lib/indexer/types";
import { Button } from "@/ui";

export type PastOrderChoice = { id: string; clearIf?: string };
type Props = { url: string; genesis: string; account: string; market: string; choice?: PastOrderChoice };
type Found = { order: IndexedOrder | null; source: IndexerHealth };

function IndexCoverage({ source }: { source: IndexerHealth }) {
  const gap = blocksBehindTarget(source);
  return <>
    <dl className="text-xs text-muted"><dt>{W.indexHeight}</dt><dd>{source.lastProcessedHeight}</dd></dl>
    <p className="text-xs text-muted">{gap === 0n ? H.lastPageAtTarget : H.lastPageBehind(gap)}</p>
  </>;
}

function lotsStillWaiting(row: Pick<ArchivedOrder, "outcome" | "lots" | "filledLots">) {
  if (!row.outcome) return null;
  if (row.outcome !== "resting") return "0";
  if (row.lots === null || row.filledLots === null) return null;
  return (BigInt(row.lots) - BigInt(row.filledLots)).toString();
}

function EarlierTerms({ order, current, scope, withdrawn }: {
  order: IndexedOrder; current?: CheckedFile; scope: TradeSnapshotScope; withdrawn: ReadonlySet<string>;
}) {
  const [id, setId] = useState("");
  const read = scope.reads.get(snapshotKey({ snapshotId: id }));
  const { prior, status, retryOutcome } = useEarlierOrderFile(current, id, read, withdrawn, scope);
  if (!current) return null;
  const row = prior ? current.file.walletOrders(order.account, order.tsMs, order.tsMs, prior.file)
    .find(item => item.id === order.id && item.termsSnapshotId === prior.anchor.snapshotId) : undefined;
  const comparison = row && compareEarlierOrder(row, order);
  const mismatch = comparison === H.fileDiffersIndex;
  return <>
    {!id && <p role="status">{H.orderFileEarlier}</p>}
    <OrderRecordPicker selected={id} onEdit={() => setId("")} label={H.earlierRecord} action={H.readEarlierTerms} before={order.snapshotId}
      pending={read?.pending ? id : undefined} onRead={number => { setId(number); void scope.check({ snapshotId: number }, "file"); }} />
    {status && <p role="status">{status}</p>}
    {retryOutcome && <Button size="sm" variant="secondary" onClick={retryOutcome}>{H.retryOutcome}</Button>}
    {prior && (!row || !row.outcome || mismatch) && <p role="status">{mismatch ? H.orderFileMismatch : H.earlierUnavailable}</p>}
    {row?.outcome && prior && comparison && !mismatch && <>
      <p>{row.filledLots === null ? W.tradedUnknown : H.fileOrderGaps}</p>
      <p>{W.pastHold}</p>
      <IndexedHistoryFields row={{ ...row, comparison, termsAnchor: prior.anchor }} fields={[...archivedOrderFields, {
        label: W.lotsWaiting, value: lotsStillWaiting,
      }]} />
      <IndexedHistoryFields row={current.anchor} fields={orderFileSourceFields} />
    </>}
  </>;
}

function OrderResult({ order, source, scope, withdrawn }: {
  order: IndexedOrder; source: IndexerHealth; scope?: TradeSnapshotScope; withdrawn: ReadonlySet<string>;
}) {
  const revoked = order.revoked || withdrawn.has(order.snapshotId);
  const check = useRef(scope?.check);
  check.current = scope?.check;
  useLayoutEffect(() => {
    if (!revoked) void check.current?.({ snapshotId: order.snapshotId }, "file");
  }, [order, revoked]);
  const read = scope?.reads.get(snapshotKey(order));
  const row = checkedOrder(order, read);
  const anchor = row.check?.anchor;
  const behind = anchor && BigInt(source.lastProcessedHeight) < BigInt(anchor.blockNumber);
  const status = revoked ? H.revoked : behind ? W.pastBehind : row.check?.label;
  const current = status === H.orderFileEarlier ? checkedFile(order.snapshotId, read) : undefined;
  return <section role="group" aria-label={W.pastGroup(order.id)} className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
    {status === H.orderFileMatch ? <>
      <p>{W.pastScope}</p>
      <p>{W.pastHold}</p>
      <IndexedHistoryFields row={row} fields={[...orderFields, {
        label: W.lotsWaiting, value: lotsStillWaiting,
      }]} />
    </> : !current && <p role="status">{status}</p>}
    {scope && <EarlierTerms key={order.snapshotId + "/" + order.id}
      order={order} current={current} scope={scope} withdrawn={withdrawn} />}
    <IndexCoverage source={source} />
  </section>;
}

function orderIdProblem(value: string) {
  if (!value || historyHeight(value)) return;
  if (/[^0-9]/.test(value)) return W.orderDigits;
  return /^0/.test(value) ? W.orderZero : W.orderTooLarge;
}

function Lookup({ url, genesis, account, market, choice }: Props) {
  const field = useId();
  const [id, setId] = useState(choice?.id ?? "");
  const problem = orderIdProblem(id);
  const problemId = field + "-problem";
  const [result, setResult] = useState<Found | "loading" | "failed" | "changed">();
  const found = typeof result === "object" ? result : undefined;
  const pending = result === "loading";
  const statusId = field + "-status";
  const status = pending ? W.pastReading : result === "changed" ? W.pastChanged :
    result === "failed" ? W.pastFailed : found && !found.order ? W.pastMissing : undefined;
  const { network } = useSnapshotWithdrawals(url, genesis, found?.source);
  const client = useQueryClient();
  // Keep each observed order's position while this wallet and market are open.
  const positions = useRef(new Map<string, { height: bigint; snapshot?: bigint }>());
  const active = useRef<AbortController>();
  useLayoutEffect(() => () => active.current?.abort(), []);
  useLayoutEffect(() => {
    // A shortcut is a user action. Forget only clears the input it referred to.
    if (!choice || (choice.clearIf !== undefined && choice.clearIf !== id)) return;
    active.current?.abort(); active.current = undefined;
    setId(choice.id);
    setResult(undefined);
  }, [choice]);

  async function lookup() {
    if (!historyHeight(id) || active.current) return;
    const job = new AbortController();
    active.current = job;
    setResult("loading");
    try {
      const reply = await createIndexerClient({ url }).orderRecord({ genesis, account, market, id }, job.signal);
      if (job.signal.aborted) return;
      if (!reply.ok) { setResult("failed"); return; }
      const { order, source } = reply.value;
      if (order?.revoked) {
        client.setQueryData<Set<string>>(withdrawnSnapshotKey(url, source.genesisHash, source.deployment),
          previous => new Set([...(previous ?? []), order.snapshotId]));
      }
      const key = JSON.stringify([source.deployment, id]);
      const previous = positions.current.get(key);
      const height = BigInt(source.lastProcessedHeight);
      const snapshot = order ? BigInt(order.snapshotId) : undefined;
      if (previous && (height < previous.height ||
          (previous.snapshot !== undefined && (snapshot === undefined || snapshot < previous.snapshot)))) {
        setResult("changed");
        return;
      }
      positions.current.set(key, { height, snapshot });
      setResult(reply.value);
    } finally {
      if (active.current === job) active.current = undefined;
    }
  }

  return <div className="order-history-controls min-w-0 space-y-2 border-t border-border py-3">
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void lookup(); }}>
      <label htmlFor={field} className="min-w-0">{H.orderId}
        <input id={field} inputMode="numeric" value={id} aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? problemId : undefined} className="block w-full rounded border border-border bg-surface px-2 py-1"
          onChange={event => {
            active.current?.abort(); active.current = undefined;
            setResult(undefined); setId(event.target.value);
          }} />
      </label>
      <Button type="submit" variant="secondary" size="sm" disabled={!historyHeight(id)}
        aria-disabled={pending || undefined} aria-describedby={status ? statusId : undefined}
        className={pending ? "cursor-wait opacity-50" : undefined}>{W.checkPast}</Button>
    </form>
    {problem && <p id={problemId} role="alert">{problem}</p>}
    {status && <p id={statusId} role="status">{status}</p>}
    <TradeSnapshotReads network={venueConfig.ok ? network : undefined}>{scope => found && <>
      {!found.order && <IndexCoverage source={found.source} />}
      {found.order && <OrderResult order={found.order} source={found.source} scope={scope}
        withdrawn={network.withdrawn} />}
    </>}</TradeSnapshotReads>
  </div>;
}

export function PastOrderLookup(props: Props) {
  const config = venueConfig.ok ? venueConfig.config : undefined;
  return <Lookup key={JSON.stringify([props.url, props.genesis, props.account, props.market, config?.pallet, config?.venueId, config?.rpcUrl])} {...props} />;
}
