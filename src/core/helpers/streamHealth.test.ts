import { describe, it, expect, vi, afterEach } from "vitest";

import {
  RETRY_CAP_MS,
  retryDelayMs,
  onStreamReconnected,
  notifyStreamReconnected,
} from "./streamHealth";
import { wsClientOptions } from "./graphql";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const noJitter = () => 0;

describe("retryDelayMs", () => {
  it("backs off exponentially from one second", () => {
    expect([0, 1, 2, 3, 4].map((n) => retryDelayMs(n, noJitter))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000,
    ]);
  });

  it("is capped, so unlimited attempts never wait minutes", () => {
    /*
      graphql-ws's own default is uncapped. With unlimited attempts that is a
      17-minute wait by the tenth try, which is "frozen" by another name.
    */
    for (const n of [5, 10, 50, 1_000]) {
      expect(retryDelayMs(n, noJitter)).toBe(RETRY_CAP_MS);
    }
    expect(retryDelayMs(1_000, () => 0.999)).toBeLessThan(RETRY_CAP_MS + 1_000);
  });

  it("adds jitter under a second", () => {
    expect(retryDelayMs(0, () => 0.5)).toBe(1_500);
  });

  it("treats a nonsense retry count as the first try", () => {
    for (const n of [-1, NaN, Infinity]) {
      expect(retryDelayMs(n, noJitter)).toBe(1_000);
    }
  });
});

describe("the reconnect signal", () => {
  it("reaches every listener, even after one throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const second = vi.fn();
    const offA = onStreamReconnected(() => {
      throw new Error("boom");
    });
    const offB = onStreamReconnected(second);
    notifyStreamReconnected();
    expect(second).toHaveBeenCalledTimes(1);
    offA();
    offB();
  });

  it("stops after unsubscribe", () => {
    const listener = vi.fn();
    const off = onStreamReconnected(listener);
    off();
    notifyStreamReconnected();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the websocket client as configured", () => {
  const options = wsClientOptions("wss://example.invalid/graphql", "token");

  it("never gives up", () => {
    // THE DEFECT: this was 5, about half a minute offline, after which every
    // live stream was dead until a reload.
    expect(options.retryAttempts).toBe(Infinity);
    expect(options.shouldRetry?.(new Error("x"))).toBe(true);
  });

  it("waits the capped backoff between tries", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    let done = false;
    void options.retryWait!(20).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(RETRY_CAP_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  it("announces a reconnect that followed a retry, and only that", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const listener = vi.fn();
    const off = onStreamReconnected(listener);
    const connected = options.on!.connected as (s: unknown, p: unknown, wasRetry: boolean) => void;

    connected(null, undefined, false); // first connection: nothing was missed
    expect(listener).not.toHaveBeenCalled();

    connected(null, undefined, true);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });
});
