import { useState } from "react";
import {
  useOpenOrders,
  useOrderHistory,
  useTradeHistory,
  useTransactions,
} from "@orderbook/core/hooks";
import { DEFAULT_BATCH_LIMIT } from "@orderbook/core/constants";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Tabs, Spinner } from "@/ui";
import { num } from "@/lib/format";

const TABS = [
  { value: "open", label: "Open Orders" },
  { value: "orders", label: "Order History" },
  { value: "trades", label: "Trade History" },
  { value: "deposits", label: "Deposits" },
  { value: "withdrawals", label: "Withdrawals" },
];

export function History() {
  const [tab, setTab] = useState("open");
  return (
    <Page>
      <PageTitle title="Activity" subtitle="Your orders, trades and transfers — newest first" />
      <ConnectGate label="Connect to view your transactions">
        <Card className="overflow-hidden">
          <div className="px-3 py-2 border-b border-border">
            <Tabs value={tab} onChange={setTab} items={TABS} />
          </div>
          <div className="min-h-[300px]">
            {tab === "open" && <OpenOrders />}
            {tab === "orders" && <OrderHistory />}
            {tab === "trades" && <TradeHistory />}
            {tab === "deposits" && <Deposits />}
            {tab === "withdrawals" && <Withdrawals />}
          </div>
        </Card>
      </ConnectGate>
    </Page>
  );
}

function Loader() {
  return <div className="flex justify-center py-14"><Spinner /></div>;
}
function Empty({ text }: { text: string }) {
  return <div className="text-center text-muted py-14 text-sm">{text}</div>;
}

function Table({ cols, children }: { cols: string; children: React.ReactNode }) {
  return <div className="text-sm" style={{ ["--cols" as any]: cols }}>{children}</div>;
}
function HeadRow({ items, grid }: { items: string[]; grid: string }) {
  return (
    <div className={`grid ${grid} gap-2 px-4 py-2.5 text-xs font-semibold text-muted border-b border-border`}>
      {items.map((h) => <span key={h} className={h.startsWith("~") ? "text-right" : ""}>{h.replace("~", "")}</span>)}
    </div>
  );
}

function OpenOrders() {
  const { openOrders, isLoading } = useOpenOrders(undefined as any) as any;
  if (isLoading) return <Loader />;
  if (!openOrders?.length) return <Empty text="No open orders" />;
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr_1fr]";
  return (
    <Table cols="5">
      <HeadRow grid={grid} items={["Pair", "Side", "~Price", "~Amount", "~Status"]} />
      {openOrders.map((o: any, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span>{o.market ?? o.symbol}</span>
          <span className={o.side === "Bid" ? "text-up" : "text-down"}>{o.side === "Bid" ? "Buy" : "Sell"}</span>
          <span className="text-right mono">{num(o.price)}</span>
          <span className="text-right mono">{num(o.qty ?? o.amount)}</span>
          <span className="text-right text-muted">{o.status ?? "OPEN"}</span>
        </div>
      ))}
    </Table>
  );
}

function OrderHistory() {
  // rowsPerPage is a required argument — the previous `useOrderHistory() as any`
  // passed none, so the page size reached the API as undefined.
  const { orderHistory, isLoading } = useOrderHistory(DEFAULT_BATCH_LIMIT);
  if (isLoading) return <Loader />;
  if (!orderHistory?.length) return <Empty text="No order history" />;
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr_1fr]";
  return (
    <Table cols="5">
      <HeadRow grid={grid} items={["Pair", "Side", "~Price", "~Amount", "~Status"]} />
      {orderHistory.map((o: any, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span>{o.market ?? o.symbol}</span>
          <span className={o.side === "Bid" ? "text-up" : "text-down"}>{o.side === "Bid" ? "Buy" : "Sell"}</span>
          <span className="text-right mono">{num(o.price)}</span>
          <span className="text-right mono">{num(o.qty ?? o.filledQuantity ?? o.amount)}</span>
          <span className="text-right text-muted">{o.status}</span>
        </div>
      ))}
    </Table>
  );
}

function TradeHistory() {
  const { trades, isLoading } = useTradeHistory(DEFAULT_BATCH_LIMIT);
  if (isLoading) return <Loader />;
  if (!trades?.length) return <Empty text="No trades yet" />;
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr]";
  return (
    <Table cols="4">
      <HeadRow grid={grid} items={["Pair", "Side", "~Price", "~Amount"]} />
      {trades.map((t: any, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span>{t.market ?? t.symbol}</span>
          <span className={t.side === "Bid" ? "text-up" : "text-down"}>{t.side === "Bid" ? "Buy" : "Sell"}</span>
          <span className="text-right mono">{num(t.price)}</span>
          <span className="text-right mono">{num(t.qty ?? t.amount)}</span>
        </div>
      ))}
    </Table>
  );
}

function Deposits() {
  const { deposits, loading } = useTransactions() as any;
  if (loading) return <Loader />;
  if (!deposits?.length) return <Empty text="No deposits" />;
  return <TxList items={deposits} />;
}
function Withdrawals() {
  const { allWithdrawals, loading } = useTransactions() as any;
  if (loading) return <Loader />;
  if (!allWithdrawals?.length) return <Empty text="No withdrawals" />;
  return <TxList items={allWithdrawals} />;
}
function TxList({ items }: { items: any[] }) {
  const grid = "grid-cols-[1.5fr_1fr_1.5fr]";
  return (
    <Table cols="3">
      <HeadRow grid={grid} items={["Asset", "~Amount", "~Status"]} />
      {items.map((t: any, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span>{t.asset?.ticker ?? t.asset ?? t.ticker}</span>
          <span className="text-right mono">{num(t.amount)}</span>
          <span className="text-right text-muted">{t.status ?? "—"}</span>
        </div>
      ))}
    </Table>
  );
}
