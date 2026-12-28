import type { Asset, Market, Trade } from "@orderbook/core/utils/orderbookService/types";
import { appMarketId } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { coinUnits } from "@/lib/wallet/exactCapacity";
import { signedTrade, snapshotKey, type SnapshotReads } from "./tradeFile";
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
  /** The size in the base coin's smallest units. */
  baseUnits: string | null;
  /** Nothing gave the size, so it comes from the lot size in the market list of today. */
  fromLots?: true;
  /** The market as the exchange lists it now. The index gives only IDs and smallest units. */
  listed?: ListedMarket;
};
export type ListedMarket = { id: string; name: string; base: Asset; quote: Asset; terms?: { lot: bigint; tick: bigint } };

/** The one listed market with this ID. Its coins must be the two that the index names. */
export function listedMarket(markets: readonly Market[], id: string): ListedMarket | undefined {
  const found = markets.filter(market => market.id === appMarketId(id));
  const [market] = found;
  if (found.length !== 1 || !market.baseAsset || !market.quoteAsset || `${market.baseAsset.id}_${market.quoteAsset.id}` !== id) return undefined;
  const { lot, tick } = market.orderTerms ?? {};
  const terms = [lot, tick].every(text => text !== undefined && /^[1-9][0-9]*$/.test(text)) ? { lot: BigInt(lot!), tick: BigInt(tick!) } : undefined;
  return { id: market.id, name: market.name, base: market.baseAsset, quote: market.quoteAsset, terms };
}

// The size of an exchange record in smallest units, if it is this side of the indexed trade.
function recordedSize(fill: IndexedTrade, role: WalletTradeLeg["role"], side: Trade["side"], trade: Trade) {
  if (trade.side !== side || trade.isReverted || fromAppTrade(trade)?.tsMs !== fill.tsMs ||
      trade.market?.id !== appMarketId(fill.market)) return null;
  const execution = trade.execution;
  if (execution && (execution.role !== role || execution.price !== fill.price || execution.lots !== fill.lots)) return null;
  const { baseAsset: base, quoteAsset: quote } = trade.market;
  if (!base || !quote || fill.market !== `${base.id}_${quote.id}` ||
      coinUnits(trade.quote_qty, quote.decimal)?.toString() !== fill.quoteAmount) return null;
  const units = coinUnits(trade.base_qty, base.decimal);
  return units === null ? null : { units, base };
}

// A recent wallet receipt is in whole coins. Compare both sources in exact smallest units
// before attributing its gross and net to the wallet's indexed buy.
function buyAmounts(fill: IndexedTrade, role: WalletTradeLeg["role"], fee: string, trade: Trade) {
  const size = recordedSize(fill, role, "Bid", trade);
  const receipt = trade.received;
  if (!size || !receipt?.coin || receipt.coin !== size.base.ticker) return null;
  const { base } = size;

  const gross = coinUnits(receipt.gross, base.decimal);
  const net = coinUnits(receipt.net, base.decimal);
  const charged = coinUnits(receipt.fee, base.decimal);
  if (gross === null || net === null || charged?.toString() !== fee || gross - charged !== net ||
      gross !== size.units) return null;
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

// The size of a sale: what the checked file and the exchange agree on, or the one that knows it.
function soldSize(fill: IndexedTrade, role: WalletTradeLeg["role"], candidates: Trade[] = [], reads?: SnapshotReads): string | null {
  const own = fill.maker === fill.taker ? [] : candidates.map(trade => recordedSize(fill, role, "Ask", trade)?.units.toString() ?? null);
  const signed = signedTrade(fill, reads)?.baseAmount;
  const known = new Set(signed === undefined ? own : [signed, ...own.filter(units => units !== null)]);
  return known.size === 1 ? [...known][0] : null;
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
export function walletTradeLegs(fills: IndexedTrade[], account: string, recent: readonly Trade[] = [], reads?: SnapshotReads,
  markets: readonly Market[] = []): WalletTradeLeg[] | null {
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
    const listed = listedMarket(markets, fill.market);
    for (const role of ["maker", "taker"] as const) {
      if (fill[role] !== account) continue;
      const maker = role === "maker";
      const selling = maker === (fill.makerSide === "sell");
      const fee = maker ? fill.makerFee : fill.takerFee;
      if (selling && BigInt(fee) > BigInt(fill.quoteAmount)) return null;
      const candidates = byId.get(fill.id);
      const leg: WalletTradeLeg = { fill, role, side: selling ? "sell" : "buy", coin: selling ? quote : base, fee,
        ...(selling ? { gross: fill.quoteAmount, net: String(BigInt(fill.quoteAmount) - BigInt(fee)), baseUnits: soldSize(fill, role, candidates, reads) }
          : { ...buyReceipt(fill, role, fee, candidates, reads), baseUnits: null }), ...(listed && { listed }) };
      if (!selling) leg.baseUnits = leg.gross;
      legs.push(leg);
      // Any record of this trade, or any check of it, comes before the lot size, also when it leaves the size open.
      const size = listed?.terms && BigInt(fill.lots) * listed.terms.lot;
      if (!size || candidates || fill.revoked || reads?.has(snapshotKey(fill)) || (!selling && size < BigInt(fee))) continue;
      Object.assign(leg, { baseUnits: String(size), fromLots: true }, !selling && { gross: String(size), net: String(size - BigInt(fee)) });
    }
  }
  return legs;
}
