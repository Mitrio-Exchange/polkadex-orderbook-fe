export type TransferPhase = "preparing" | "wallet" | "network" | "request";
export type TransferControl = { onProgress?: (phase: TransferPhase) => void; canSend?: () => boolean };
export type DepositReceipt = { state: "finalized"; hash: string; blockHash: string; ingressNonce: string };
export type TransferOutcome = DepositReceipt
  | { state: "requested"; seq: number }
  | { state: "failed"; hash: string }
  | { state: "refused" }
  | { state: "unknown"; hash?: string };
