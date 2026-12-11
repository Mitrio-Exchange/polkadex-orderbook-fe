import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import { appMarketId } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { coinUnits } from "@/lib/wallet/exactCapacity";
import { signedTrade, type SnapshotReads } from "./tradeFile";
import { fromAppTrade } from "./merge";
import type { IndexedTrade } from "./types";

export type WalletTradeLeg = {
  fill: IndexedTrade;
  role: "maker" | "taker";
  side: "buy" | "sell";
  coin: string;
  fee: string;
  gross: string | null;
  net: string | null;
  buyEvidence?: "file" | "excessFee" | "conflict";
};

// A recent wallet receipt is in whole coins. Compare both sources in exact smallest units
// before attributing its gross and net to the wallet's indexed buy.
function buyAmounts(fill: IndexedTrade, role: WalletTradeLeg["role"], fee: string, trade: Trade) {
  if (trade.side !== "Bid" || trade.isReverted || fromAppTrade(trade)?.tsMs !== fill.tsMs ||
      trade.market?.id !== appMarketId(fill.market)) return null;
  const execution = trade.execution;
  if (execution && (execution.role !== role || execution.price !== fill.price || execution.lots !== fill.lots)) return null;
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

function matchedBuy(fill: IndexedTrade, role: WalletTradeLeg["role"], fee: string, candidates?: Trade[]) {
  if (!candidates || fill.maker === fill.taker) return null;
  let agreed: { gross: string; net: string } | null = null;
  for (const candidate of candidates) {
    const amounts = buyAmounts(fill, role, fee, candidate);
    // Every candidate already matches the same indexed fee. Equal gross therefore implies equal net.
    if (!amounts || (agreed && agreed.gross !== amounts.gross)) return null;
    agreed = amounts;
  }
  return agreed;
}

function buyReceipt(fill: IndexedTrade, role: WalletTradeLeg["role"], fee: string, candidates?: Trade[], reads?: SnapshotReads):
  Pick<WalletTradeLeg, "gross" | "net" | "buyEvidence"> {
  const checked = signedTrade(fill, reads);
  if (!checked) return matchedBuy(fill, role, fee, candidates) ?? { gross: null, net: null };
  const gross = checked.baseAmount;
  const net = BigInt(gross) - BigInt(fee);
  if (net < 0n) return { gross: null, net: null, buyEvidence: "excessFee" };
  // Multiple gateway rows can share an ID. One incomplete row cannot erase a valid disagreement.
  const conflict = fill.maker !== fill.taker && candidates?.some(candidate => {
    const recent = buyAmounts(fill, role, fee, candidate);
    return recent !== null && recent.gross !== gross;
  });
  if (conflict) return { gross: null, net: null, buyEvidence: "conflict" };
  return { gross, net: net.toString(), buyEvidence: "file" };
}

// A self-trade contributes one fill and two distinct receipts for the wallet.
export function walletTradeLegs(fills: IndexedTrade[], account: string, recent: readonly Trade[] = [], reads?: SnapshotReads): WalletTradeLeg[] | null {
  const byId = new Map<string, Trade[]>();
  for (const trade of recent) {
    const group = byId.get(trade.tradeId);
    if (group) group.push(trade);
    else byId.set(trade.tradeId, [trade]);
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
        : buyReceipt(fill, role, fee, byId.get(fill.id), reads);
      legs.push({ fill, role, side: selling ? "sell" : "buy", coin: selling ? quote : base, fee, ...amounts });
    }
  }
  return legs;
}
