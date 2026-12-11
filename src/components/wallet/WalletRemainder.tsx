import type { BalanceReadState } from "@/lib/wallet/balanceFreshness";
import { FUNDS } from "@/copy/funds";
import { WALLET_REMAINDER as T } from "@/copy/walletRemainder";
import { amountText } from "@/lib/trade/display";
import type { WalletRemainderEstimate } from "@/lib/wallet/walletRemainder";

export function WalletRemainder({ estimate, coin, nativeCoin, isNative, walletState }: {
  estimate: WalletRemainderEstimate; coin: string; nativeCoin: string; isNative: boolean;
  walletState: BalanceReadState | undefined;
}) {
  const rows = [{ coin, amount: estimate.asset }, ...(isNative ? [] : [{ coin: nativeCoin, amount: estimate.native }])];
  return <section aria-label={T.title} className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
    <h3 className="font-semibold">{T.title}</h3>
    <dl className="flex flex-col gap-1" aria-live="polite" aria-atomic="true">
      {rows.map((row, index) => <div key={index} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <dt>{row.coin}</dt>
        <dd className="tabular-nums [overflow-wrap:anywhere]">{row.amount === null ? T.unknown : T.about(amountText(row.amount, 38, "down"), row.coin)}</dd>
      </div>)}
    </dl>
    {walletState !== "ready" && <p role="status" className="text-xs text-muted">{walletState === "stale" ? FUNDS.walletStale : walletState === "failed" ? T.failed : T.loading}</p>}
    <p className="text-xs text-muted">{T.estimate}</p>
    <p className="text-xs text-muted">{T.locked(nativeCoin)}</p>
  </section>;
}
