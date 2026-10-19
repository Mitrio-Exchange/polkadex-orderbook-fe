/**
 * Live streams after a dropped connection.
 *
 * THE DEFECT. graphql-ws was configured with `retryAttempts: 5`. Its default
 * backoff is about 1 + 2 + 4 + 8 + 16 seconds, so any outage longer than
 * roughly half a minute - a laptop lid closed over lunch, a train tunnel, a
 * Wi-Fi handover that stalls - exhausted the retries, and the client then
 * errored every subscription. Nothing resubscribed. The order book, balances,
 * open orders and trades all stopped moving, with no message, until a reload.
 *
 * And even a reconnect INSIDE the retry budget lost every event sent while the
 * socket was down. Book diffs here carry absolute levels (set qty, 0 deletes),
 * so a missed diff leaves a stale level - possibly a crossed book - until that
 * exact price changes again.
 *
 * So two things, both here and both import-free so they can be tested:
 *   - never give up, with a CAPPED backoff (the library default is uncapped
 *     exponential, which with unlimited attempts would wait 17 minutes by the
 *     tenth try)
 *   - announce every reconnect that followed a retry, so whoever holds
 *     snapshots can refetch them (the subscription provider does)
 *
 * Both rules now serve the venue's streams (src/venue/stream.ts and the venue
 * service), which replaced that GraphQL client.
 */

export const RETRY_CAP_MS = 30_000;
const RETRY_BASE_MS = 1_000;
const JITTER_MS = 1_000;

/**
 * Wait before reconnect attempt `retries` (0-based): 1s, 2s, 4s ... capped at
 * 30s, plus up to 1s of jitter so a server restart is not met by every client
 * at the same instant.
 */
export const retryDelayMs = (retries: number, random: () => number = Math.random): number => {
  const n = Number.isFinite(retries) && retries > 0 ? retries : 0;
  const base = Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** n);
  return base + Math.floor(random() * JITTER_MS);
};

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribe to reconnects. Returns the unsubscribe function. */
export const onStreamReconnected = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Called when a venue stream is live again after a drop (venue service). */
export const notifyStreamReconnected = (): void => {
  listeners.forEach((listener) => {
    // One failing listener must not stop the others refetching.
    try {
      listener();
    } catch (error) {
      console.error("[streams] reconnect listener failed:", error);
    }
  });
};
