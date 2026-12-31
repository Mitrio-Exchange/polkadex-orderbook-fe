import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useContext } from "react";

// The venue service: `configured` fails as an unset VENUE_* setting does, before any read.
const configured = vi.fn();
const markets = vi.fn();

vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => {
    configured();
    return { markets: () => markets() };
  },
}));

const { OrderbookServiceProvider } = await import("./provider");
const { Context } = await import("./context");

/*
 * THE KILL-TEST, IN UNIT FORM.
 *
 * E1-S4 asks for GRAPHQL_URL pointed at a dead host, with every list expected
 * to say "Could not load" rather than its empty text. This is the same event at
 * the only place it originates: this provider is the single source of markets
 * and assets for the whole app.
 *
 * Before the fix it was `enable().then(...)` with no `.catch`. A rejection went
 * unhandled, setState never ran, `isReady()` stayed false, and every consumer -
 * which all compute `loading: !isReady` - spun forever. The exchange looked
 * like it was thinking. It had already given up.
 */
function Probe() {
  const { isError, errorMessage, markets } = useContext(Context);
  return (
    <div>
      <span data-testid="error">{String(isError)}</span>
      <span data-testid="message">{errorMessage ?? ""}</span>
      <span data-testid="count">{markets.length}</span>
    </div>
  );
}

const renderProvider = () =>
  render(
    <OrderbookServiceProvider>
      <Probe />
    </OrderbookServiceProvider>
  );

describe("OrderbookServiceProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configured.mockImplementation(() => undefined);
  });


  it("does not claim a coin list read before the provider mounts", () => {
    function Outside() {
      expect(useContext(Context)).toMatchObject({ isReady: false, isReading: false });
      return null;
    }
    render(<Outside />);
  });

  it("marks the shared coin list pending through refresh, failure and recovery with cached rows", async () => {
    let state!: React.ContextType<typeof Context>;
    function Observe() {
      state = useContext(Context);
      return null;
    }
    markets.mockResolvedValueOnce({ markets: [], assets: [{ id: "native" }] });
    render(<OrderbookServiceProvider><Observe /></OrderbookServiceProvider>);
    await waitFor(() => expect(state.isReady).toBe(true));
    let reject!: (error: Error) => void;
    markets.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    let pending!: Promise<void>;
    act(() => { pending = state.enable(); });
    expect.soft(state).toMatchObject({ isReading: true, isReady: true, assets: [{ id: "native" }] });
    await act(async () => { reject(Error("offline")); await pending; });
    expect.soft(state).toMatchObject({ isReading: false, isError: true });
    markets.mockResolvedValueOnce({ markets: [], assets: [{ id: "local:7" }] });
    act(() => { pending = state.enable(); });
    expect.soft(state).toMatchObject({ isReading: true, isError: false });
    await act(async () => { await pending; });
    expect(state).toMatchObject({ isReading: false, isError: false, assets: [{ id: "local:7" }] });
  });

  it("shares a retry, reports another failed read and permits a later recovery", async () => {
    let state!: React.ContextType<typeof Context>;
    function Observe() {
      state = useContext(Context);
      return null;
    }
    markets.mockRejectedValueOnce(Error("offline"));
    render(<OrderbookServiceProvider><Observe /></OrderbookServiceProvider>);
    await waitFor(() => expect(state.isError).toBe(true));
    let reject!: (reason: Error) => void;
    const pending = new Promise((_, fail) => { reject = fail; });
    markets.mockReturnValue(pending);
    let attempts!: Promise<unknown>;
    act(() => { attempts = Promise.allSettled([state.enable(), state.enable()]); });
    expect.soft(markets).toHaveBeenCalledTimes(2);
    expect(state.isError).toBe(false);
    expect(state.isReady).toBe(false);
    await act(async () => {
      reject(Error("still offline"));
      await attempts;
    });
    expect(state.isError).toBe(true);
    expect(state.errorMessage).toBe("still offline");
    expect(state.isReady).toBe(false);
    markets.mockResolvedValue({ markets: [{ id: "native-local:7" }], assets: [] });
    await act(async () => { await state.enable(); });
    expect(markets).toHaveBeenCalledTimes(3);
    expect(state.isError).toBe(false);
    expect(state.errorMessage).toBeUndefined();
    expect(state.isReady).toBe(true);
    expect(state.markets).toEqual([{ id: "native-local:7" }]);
  });

  it("records a failed markets read instead of swallowing it", async () => {
    markets.mockRejectedValue(new Error("Failed to fetch"));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("error").textContent).toBe("true")
    );
  });

  it("keeps the engine's own wording, so the console is worth reading", async () => {
    // "Something went wrong" would destroy the only clue about WHICH host is
    // unreachable. The UI decides what a user sees; this is what a developer
    // needs at 2am.
    markets.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:9944"));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("message").textContent).toContain("ECONNREFUSED")
    );
  });

  it("reports a failure when the venue is not configured, not just a failed read", async () => {
    configured.mockImplementation(() => {
      throw new Error("The venue is not configured: VENUE_GATEWAY_URL is not set.");
    });

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("message").textContent).toContain("VENUE_GATEWAY_URL")
    );
    // The read must never have been reached.
    expect(markets).not.toHaveBeenCalled();
  });

  it("does not claim failure on a healthy load", async () => {
    markets.mockResolvedValue({ markets: [{ id: "native-local:7" }], assets: [{ id: "native" }] });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("1"));
    expect(screen.getByTestId("error").textContent).toBe("false");
  });

  it("survives a rejection that is not an Error object", async () => {
    // Apollo and the ws transport both reject with plain objects and strings in
    // places. `e.message` on those is undefined, and an undefined message that
    // reads as "no error" would put us straight back to the silent spinner.
    markets.mockRejectedValue("socket hang up");

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("message").textContent).toBe("socket hang up")
    );
  });
});
