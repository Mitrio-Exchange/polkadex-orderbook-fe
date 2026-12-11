import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import { appMarketId } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { coinUnits } from "@/lib/wallet/exactCapacity";
import type { IndexedTrade } from "./types";

export type WalletTradeLeg = {
  fill: IndexedTrade;
  role: "maker" | "taker";
  side: "buy" | "sell";
  coin: string;
  fee: string;
  gross: string | null;
  net: string | null;
};

// A recent wallet receipt is in whole coins. Compare both sources in exact smallest units
// before attributing its gross and net to the wallet's indexed buy.
function matchedBuy(fill: IndexedTrade, fee: string, trade?: Trade | null) {
  if (!trade || trade.side !== "Bid" || trade.isReverted || fill.maker === fill.taker ||
      trade.timestamp?.getTime?.() !== fill.tsMs || trade.market?.id !== appMarketId(fill.market)) return null;
  const { baseAsset: base, quoteAsset: quote } = trade.market;
  const receipt = trade.received;
  if (!receipt?.coin || !base || !quote || receipt.coin !== base.ticker ||
      fill.market !== `${base.id}_${quote.id}`) return null;

  const gross = coinUnits(receipt.gross, base.decimal);
  const net = coinUnits(receipt.net, base.decimal);
  const charged = coinUnits(receipt.fee, base.decimal);
  if (gross === null || net === null || charged?.toString() !== fee || gross - charged !== net ||
      gross !== coinUnits(trade.base_qty, base.decimal) ||
      coinUnits(trade.quote_qty, quote.decimal)?.toString() !== fill.quoteAmount) return null;
  return { gross: gross.toString(), net: net.toString() };
}

// A self-trade contributes one fill and two distinct receipts for the wallet.
export function walletTradeLegs(fills: IndexedTrade[], account: string, recent: readonly Trade[] = []): WalletTradeLeg[] | null {
  const byId = new Map<string, Trade | null>();
  for (const trade of recent) {
    byId.set(trade.tradeId, byId.has(trade.tradeId) ? null : trade);
  }
  const ids = new Set<string>();
  const legs: WalletTradeLeg[] = [];
  for (const fill of fills) {
    if (ids.has(fill.id) || (fill.maker !== account && fill.taker !== account)) return null;
    ids.add(fill.id);
    const [base, quote] = fill.market.split("_");
    for (const role of ["maker", "taker"] as const) {
      if (fill[role] !== account) continue;
      const maker = role === "maker";
      const selling = maker === (fill.makerSide === "sell");
      const fee = maker ? fill.makerFee : fill.takerFee;
      if (selling && BigInt(fee) > BigInt(fill.quoteAmount)) return null;
      const amounts = selling
        ? { gross: fill.quoteAmount, net: String(BigInt(fill.quoteAmount) - BigInt(fee)) }
        : matchedBuy(fill, fee, byId.get(fill.id)) ?? { gross: null, net: null };
      legs.push({ fill, role, side: selling ? "sell" : "buy", coin: selling ? quote : base, fee, ...amounts });
    }
  }
  return legs;
}
