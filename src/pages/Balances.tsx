import { useNavigate } from "react-router-dom";
import { useFunds } from "@orderbook/core/hooks";
import { RiArrowUpLine, RiArrowDownLine, RiArrowLeftRightLine } from "@remixicon/react";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button, Spinner } from "@/ui";
import { num } from "@/lib/format";

export function Balances() {
  return (
    <Page>
      <PageTitle title="Balances" subtitle="Your tradable balance and on-chain funds in one place" />
      <ConnectGate label="Connect to view your balances">
        <BalancesTable />
      </ConnectGate>
    </Page>
  );
}

function BalancesTable() {
  const navigate = useNavigate();
  const { balances, loading } = useFunds() as any;
  const rows = (balances || []).filter((b: any) => b?.asset);

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-[2fr_1fr_1fr_1.4fr] gap-2 px-4 py-3 text-xs font-semibold text-muted border-b border-border">
        <span>Asset</span>
        <span className="text-right">Tradable</span>
        <span className="text-right">On-chain</span>
        <span className="text-right">Actions</span>
      </div>
      {loading && <div className="flex justify-center py-12"><Spinner /></div>}
      {!loading && rows.length === 0 && (
        <div className="text-center text-muted py-12 text-sm">No assets yet - deposit to get started.</div>
      )}
      {rows.map((b: any, i: number) => (
        <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1.4fr] gap-2 px-4 py-3.5 items-center border-b border-border/60 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <span className="w-7 h-7 rounded-full bg-surface-2 grid place-items-center text-xs">
              {(b.asset.ticker || b.asset.name || "?").slice(0, 2)}
            </span>
            <div className="flex flex-col">
              <span>{b.asset.ticker || b.asset.name}</span>
              <span className="text-xs text-muted">{b.asset.name}</span>
            </div>
          </div>
          <span className="text-right mono font-semibold">{num(b.free, 6)}</span>
          <span className="text-right mono text-muted">{num(b.onChainBalance, 6)}</span>
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => navigate("/deposit")}>
              <RiArrowDownLine className="w-3.5 h-3.5" /> Deposit
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate("/withdraw")}>
              <RiArrowUpLine className="w-3.5 h-3.5" /> Withdraw
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate("/transfer")}>
              <RiArrowLeftRightLine className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ))}
    </Card>
  );
}
