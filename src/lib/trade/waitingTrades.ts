export const WAITING_TRADES_REFRESH_MS = 15_000;
export const WAITING_TRADES_MAX_AGE_MS = 30_000;
export const WAITING_TRADES_ROW_LIMIT = 500;
export const WAITING_TRADES_PAGE_LIMIT = 10;

export type WaitingTrade = { id: number; side: "buy" | "sell"; price: string; remaining: string; held: string;
  progress?: { original: string; filled: string } | null;
};
export type WaitingTrades = { seq: number; checkedAt: number; complete: boolean; rows: WaitingTrade[] };
export class WaitingTradesError extends Error {
  constructor(readonly reason: "failed" | "changed" | "locked" | "access" | "busy") { super(reason); }
}
