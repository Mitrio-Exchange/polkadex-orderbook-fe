export type ResultBalanceTarget = { mainAddress: string; tradeAddress: string; marketId: string; orderId: number };
export type ResultBalances = { seq: number; rows: { assetId: string; ticker: string; decimals: number; free: string; reserved: string }[] };
export class ResultBalanceError extends Error {
  constructor(readonly reason: "failed" | "behind" | "locked") { super(reason); }
}
