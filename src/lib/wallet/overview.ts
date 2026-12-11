import { balanceText } from "./exactCapacity";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import type { BalanceReadState } from "./balanceFreshness";

export type ReadState = BalanceReadState;
type CoinBalance = {
  asset: { id: string; ticker: string; name: string; decimal: number };
  freeText?: unknown;
  reservedText?: unknown;
  onChainBalance?: unknown;
};

function coinUnits(value: unknown, decimals: number): bigint | null {
  if (!Number.isSafeInteger(decimals) || decimals < 0 || decimals > 38) return null;
  const exact = balanceText(value);
  const units = exact === null ? null : textUnits(exact, decimals);
  return units !== null && units < (1n << 128n) ? units : null;
}

/** The exchange total includes waiting trades. The wallet is a separate observation. */
export function toAssetRow(balance: CoinBalance, tradingState: ReadState, walletState: ReadState) {
  const { id, name, ticker, decimal } = balance.asset;
  const free = coinUnits(balance.freeText, decimal);
  const reserved = coinUnits(balance.reservedText, decimal);
  const onChain = coinUnits(balance.onChainBalance, decimal);
  const ready = tradingState === "ready" ? free : null;
  const held = tradingState === "ready" ? reserved : null;
  const wallet = walletState === "ready" ? onChain : null;
  const show = (n: bigint | null) => n === null ? null : unitsText(n, decimal);
  return {
    id, name, ticker, ready: show(ready), held: show(held), wallet: show(wallet),
    total: ready !== null && held !== null ? show(ready + held) : null,
    cachedTrading: free !== null || reserved !== null, cachedWallet: onChain !== null,
  };
}

export type AssetRow = ReturnType<typeof toAssetRow>;
export const isZeroRow = (row: AssetRow) => row.total === "0" && row.wallet === "0";
