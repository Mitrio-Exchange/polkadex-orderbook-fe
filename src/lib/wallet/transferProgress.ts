import { LOCAL_DEPOSIT_LIMIT } from "@/copy/localDepositLimit";

export class DepositMinimumError extends Error {
  constructor(readonly minimum: string, readonly ticker: string) {
    super(LOCAL_DEPOSIT_LIMIT.keep(minimum, ticker));
  }
}

export type TransferPhase = "preparing" | "wallet" | "network" | "request";
export type TransferControl = { onProgress?: (phase: TransferPhase) => void; canSend?: () => boolean };
export type DepositReceipt = { state: "finalized"; hash: string; blockHash: string; ingressNonce: string };
export type TransferOutcome = DepositReceipt
  | { state: "requested"; seq: number }
  | { state: "failed"; hash: string }
  /** `closed`: the exchange took no new sends. The amount is not the reason. */
  | { state: "refused"; closed?: true }
  | { state: "unknown"; hash?: string };
