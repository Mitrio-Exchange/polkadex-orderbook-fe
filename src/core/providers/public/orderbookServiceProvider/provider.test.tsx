import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useContext } from "react";

const isReady = vi.fn();
const getMarkets = vi.fn();
const getAssets = vi.fn();
const init = vi.fn();

vi.mock("@orderbook/core/utils/orderbookService", () => ({
  engineOrderbookService: {
    isReady: () => isReady(),
    init: () => init(),
    query: {
      getMarkets: () => getMarkets(),
      getAssets: () => getAssets(),
    },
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
    isReady.mockReturnValue(true);
    init.mockResolvedValue(undefined);
  });

  it("records a failed markets read instead of swallowing it", async () => {
    getMarkets.mockRejectedValue(new Error("Failed to fetch"));
    getAssets.mockResolvedValue([]);

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("error").textContent).toBe("true")
    );
  });

  it("keeps the engine's own wording, so the console is worth reading", async () => {
    // "Something went wrong" would destroy the only clue about WHICH host is
    // unreachable. The UI decides what a user sees; this is what a developer
    // needs at 2am.
    getMarkets.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:9944"));
    getAssets.mockResolvedValue([]);

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("message").textContent).toContain("ECONNREFUSED")
    );
  });

  it("reports a failure when init itself throws, not just the queries", async () => {
    isReady.mockReturnValue(false);
    init.mockRejectedValue(new Error("bad GRAPHQL_URL"));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("error").textContent).toBe("true")
    );
    // The queries must never have been reached.
    expect(getMarkets).not.toHaveBeenCalled();
  });

  it("does not claim failure on a healthy load", async () => {
    getMarkets.mockResolvedValue([{ id: "PDEX-USDT" }]);
    getAssets.mockResolvedValue([{ id: "PDEX" }]);

    renderProvider();

    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("1"));
    expect(screen.getByTestId("error").textContent).toBe("false");
  });

  it("survives a rejection that is not an Error object", async () => {
    // Apollo and the ws transport both reject with plain objects and strings in
    // places. `e.message` on those is undefined, and an undefined message that
    // reads as "no error" would put us straight back to the silent spinner.
    getMarkets.mockRejectedValue("socket hang up");
    getAssets.mockResolvedValue([]);

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("message").textContent).toBe("socket hang up")
    );
  });
});
