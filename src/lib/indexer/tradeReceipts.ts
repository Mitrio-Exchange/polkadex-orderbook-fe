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

// A self-trade contributes one fill and two distinct receipts for the wallet.
export function walletTradeLegs(fills: IndexedTrade[], account: string): WalletTradeLeg[] | null {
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
      legs.push({ fill, role, side: selling ? "sell" : "buy", coin: selling ? quote : base, fee,
        gross: selling ? fill.quoteAmount : null, net: selling ? String(BigInt(fill.quoteAmount) - BigInt(fee)) : null });
    }
  }
  return legs;
}
