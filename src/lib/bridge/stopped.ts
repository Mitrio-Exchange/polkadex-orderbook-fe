/**
 * A bridge send whose outcome is known: no coins moved. Every other failure stays unknown, because the
 * request may have reached the network.
 *
 * wallet: the wallet did not send the approval. waiting: its result is not known yet.
 * approval: the bridge may take less than the amount. trial: the network would turn the request down.
 * closed: the bridge does not take this coin now. changed: its fee or its limits are not the ones shown.
 * unread: the network could not be reached. refused: the request was sent and the network turned it down.
 */
export type StopReason = "wallet" | "waiting" | "approval" | "trial" | "unread" | "refused" | "closed" | "changed";

export class BridgeStopped extends Error {
  constructor(readonly reason: StopReason, readonly cause?: unknown) {
    super(`The bridge send stopped: ${reason}`);
  }
}
