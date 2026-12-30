import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecentPrices } from "./RecentPrices";
import { RECENT_PRICES_MAX_AGE_MS, type RecentPrices as Prices } from "@/lib/chart/recentPrices";
import { RECENT_PRICES as T } from "@/copy/recentPrices";
import { VenueError } from "@/venue/errors";

const read = vi.hoisted(() => vi.fn());
const config = vi.hoisted(() => ({ gatewayUrl: "https://venue.test", genesisHash: "0xchain", venueId: 0 }));
vi.mock("@/config/venue", () => ({ venueConfig: { ok: true, config } }));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ recentPrices: read }) }));
let client: QueryClient;
const sample = (): Prices => ({ seq: 26, checkedAt: Date.now(), points: [
  { at: 1759159000000, units: "1000", price: "1" },
  { at: 1759159060000, units: "2000", price: "2" },
] });
const tree = (marketId = "native-local:7") => <QueryClientProvider client={client}>
  <RecentPrices marketId={marketId} base="PDEX" quote="USDT" />
</QueryClientProvider>;
beforeEach(() => { client = new QueryClient(); read.mockReset(); config.gatewayUrl = "https://venue.test"; });
afterEach(() => { client.clear(); vi.useRealTimers(); focusManager.setFocused(undefined); onlineManager.setOnline(true); });

describe("Simple recent prices with a real query lifecycle", () => {
  it("provides a full touch target for price details", async () => {
    read.mockResolvedValue(sample());
    render(tree());
    await screen.findByRole("img", { name: T.chart });
    const summary = screen.getByText(T.details);
    expect(summary).toHaveClass("min-h-[44px]");
    fireEvent.click(summary);
    expect(screen.getByRole("table", { name: T.table })).toBeVisible();
  });

  it("keeps missing market details inline and lets the reader check the same pair again", async () => {
    const market = "native-local:7";
    read.mockRejectedValueOnce(new VenueError({
      kind: "invalid", message: "Choose a loaded market to read its prices.",
    })).mockResolvedValueOnce(sample());
    render(tree(market));
    const status = screen.getByRole("status");
    const retry = await screen.findByRole("button", { name: T.refresh });
    expect.soft(status).toHaveTextContent(/could not read the market details/i);
    expect.soft(status).toHaveTextContent(T.refresh);
    expect(status).not.toHaveTextContent(/choose a loaded market/i);
    expect(status).not.toHaveTextContent(T.failed);
    expect(status).not.toHaveTextContent(T.empty);
    expect(retry).toHaveAccessibleDescription(status.textContent!);
    // The global query handler otherwise repeats the service error in a
    // notice that can outlive Simple after the reader switches views.
    const query = client.getQueryCache().find({ queryKey: ["venue", "recentPrices"], exact: false });
    expect.soft(query?.meta?.errorShownInline).toBe(true);
    retry.focus();
    fireEvent.click(retry);
    expect(await screen.findByRole("img", { name: T.chart })).toBeVisible();
    expect(status).toBeEmptyDOMElement();
    expect(retry).toHaveFocus();
    expect(read.mock.calls.map(([id]) => id)).toEqual([market, market]);
  });

  it("preserves a stale chart when market details go missing and clears the warning after recovery", async () => {
    read.mockResolvedValueOnce(sample())
      .mockRejectedValueOnce(new VenueError({ kind: "invalid", message: "No terms" }))
      .mockResolvedValueOnce({ ...sample(), points: [sample().points[1]] });
    render(tree());
    const chart = await screen.findByRole("img");
    const retry = screen.getByRole("button", { name: T.refresh });
    fireEvent.click(retry);
    await screen.findByText(T.stale);
    expect.soft(chart).toHaveAccessibleDescription(/old.*market details/i);
    expect.soft(retry).toHaveAccessibleDescription(/market details.*Check prices/i);
    expect(screen.queryByText(T.empty)).toBeNull();
    fireEvent.click(retry);
    await screen.findByText(T.single);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(retry).not.toHaveAttribute("aria-describedby");
  });

  it("keeps unrelated chart failures inline without suggesting missing market details", async () => {
    read.mockRejectedValue(new VenueError({ kind: "malformed", message: "Malformed row" }));
    render(tree());
    await screen.findByText(T.failed);
    expect(screen.getByRole("status")).not.toHaveTextContent(/market details|Malformed row/i);
    expect(client.getQueryCache().getAll()[0].meta?.errorShownInline).toBe(true);
  });

  it("provides a full touch target for retry after a price failure", async () => {
    read.mockRejectedValue(Error("offline"));
    render(tree());
    await screen.findByText(T.failed);
    expect(screen.getByRole("button", { name: T.refresh })).toHaveClass("min-h-[44px]");
  });

  it("keeps a failed price check reachable while retrying without duplicate reads", async () => {
    let finish!: (prices: Prices) => void;
    read.mockRejectedValueOnce(Error("offline")).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(tree());
    await screen.findByText(T.failed);
    const retry = screen.getByRole("button", { name: T.refresh });
    retry.focus();
    fireEvent.click(retry);
    await screen.findByRole("button", { name: T.checking });
    expect(retry).toBeEnabled();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(retry);
    expect(read).toHaveBeenCalledTimes(2);
    await act(async () => finish(sample()));
    await screen.findByRole("img", { name: T.chart });
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
  });

  it("shows loading, then a bounded chart with dates, source limits and readable prices", async () => {
    let finish!: (prices: Prices) => void;
    read.mockReturnValue(new Promise((resolve) => { finish = resolve; })); render(tree());
    expect(screen.getByText(T.loading)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    await act(async () => finish(sample()));
    expect(await screen.findByRole("img", { name: T.chart })).toBeInTheDocument();
    expect(screen.getByText(T.limited)).toBeInTheDocument();
    expect(screen.getByText(T.spacing)).toBeInTheDocument();
    expect(screen.getAllByText(/2025-09-29 15:16:40 UTC/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/2025-09-29 15:17:40 UTC/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText(T.details));
    const table = screen.getByRole("table", { name: T.table });
    expect(within(table).getByText("1 USDT")).toBeInTheDocument();
    expect(within(table).getByText("2 USDT")).toBeInTheDocument();
    expect(screen.getByText(T.source)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "1D" })).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledWith("native-local:7", expect.any(AbortSignal));
  });
  it("distinguishes a failed read from a successful empty window and can retry", async () => {
    read.mockRejectedValue(new Error("private node diagnostic")); render(tree());
    expect(await screen.findByText(T.failed)).toBeInTheDocument();
    expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
    expect(screen.queryByText("private node diagnostic")).not.toBeInTheDocument();
    read.mockResolvedValue({ ...sample(), points: [] });
    fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.empty)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    read.mockResolvedValue(sample()); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByRole("img")).toBeInTheDocument();
  });
  it("marks retained data as old after refresh failure, then replaces the whole window on success", async () => {
    read.mockResolvedValue(sample()); render(tree()); await screen.findByRole("img");
    read.mockRejectedValue(new Error("offline")); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.stale)).toBeInTheDocument();
    expect(screen.getByRole("img")).toBeInTheDocument();
    read.mockResolvedValue({ ...sample(), points: [sample().points[1]] });
    fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.single)).toBeInTheDocument();
    expect(screen.queryByText(T.stale)).not.toBeInTheDocument();
    expect(screen.getByRole("img").querySelector("polyline")).toBeNull();
  });
  it("does not keep claiming an empty window after its refresh fails", async () => {
    read.mockResolvedValue({ ...sample(), points: [] }); render(tree()); await screen.findByText(T.empty);
    read.mockRejectedValue(new Error("offline")); fireEvent.click(screen.getByRole("button", { name: T.refresh }));
    expect(await screen.findByText(T.failed)).toBeInTheDocument();
    expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
  });
  it("cancels old-market reads, rejects late replies, and clears the query on unmount", async () => {
    let finish!: (prices: Prices) => void;
    read.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const view = render(tree()); const signal = read.mock.calls[0][1];
    read.mockResolvedValue({ ...sample(), points: [] }); view.rerender(tree("native-local:8"));
    expect(signal.aborted).toBe(true); await screen.findByText(T.empty);
    await act(async () => finish(sample()));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(read).toHaveBeenLastCalledWith("native-local:8", expect.any(AbortSignal));
    view.unmount();
  });
  it("cancels the active request on unmount and does not overlap manual checks", () => {
    read.mockReturnValue(new Promise(() => {})); const view = render(tree());
    fireEvent.click(screen.getByRole("button", { name: T.checking }));
    expect(read).toHaveBeenCalledTimes(1);
    const signal = read.mock.calls[0][1]; view.unmount(); expect(signal.aborted).toBe(true);
  });
  it("does not reuse a different node's cached prices for the same pair", async () => {
    read.mockResolvedValue(sample()); const view = render(tree()); await screen.findByRole("img");
    config.gatewayUrl = "https://other-node.test";
    read.mockReturnValue(new Promise(() => {})); view.rerender(tree());
    expect(screen.getByText(T.loading)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    view.unmount();
  });
  it("shows a failed read when the browser reports offline", async () => {
    onlineManager.setOnline(false); read.mockRejectedValue(new Error("offline")); render(tree());
    expect(await screen.findByText(T.failed)).toBeInTheDocument(); expect(read).toHaveBeenCalledTimes(1);
  });
  it("expires background data, skips hidden polling and refreshes on focus", async () => {
    vi.useFakeTimers(); focusManager.setFocused(false); read.mockImplementation(async () => sample());
    const view = render(tree()); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByRole("img").querySelector("polyline")).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(RECENT_PRICES_MAX_AGE_MS); });
    expect(screen.getByText(T.stale)).toBeInTheDocument(); expect(read).toHaveBeenCalledTimes(1);
    await act(async () => { focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(1); });
    expect(read).toHaveBeenCalledTimes(2); expect(screen.queryByText(T.stale)).not.toBeInTheDocument();
    view.unmount();
  });
  it.each([false, true])("explains a busy feed and automatically retries with cached prices: %s", async cached => {
    vi.useFakeTimers(); focusManager.setFocused(true);
    if (cached) read.mockResolvedValueOnce(sample());
    read.mockRejectedValueOnce(new VenueError({ kind: "rate_limited", status: 429, message: "private limit details" }));
    const view = render(tree());
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    if (cached) {
      fireEvent.click(screen.getByRole("button", { name: T.refresh }));
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(screen.getByRole("img", { name: T.chart })).toBeVisible();
      expect(screen.getByRole("status")).toHaveTextContent(/paused|old/i);
    }
    expect(screen.getByRole("status")).toHaveTextContent(/busy.*try again for you/i);
    expect(document.body).not.toHaveTextContent("private limit details");
    read.mockResolvedValue(sample());
    await act(async () => { await vi.advanceTimersByTimeAsync(60_001); });
    expect(screen.getByRole("img", { name: T.chart })).toBeVisible();
    expect(screen.getByRole("status")).not.toHaveTextContent(/busy/i);
    view.unmount();
  });

  it("does not bypass a busy feed delay on manual retry or focus", async () => {
    vi.useFakeTimers(); focusManager.setFocused(true);
    read.mockRejectedValue(new VenueError({ kind: "rate_limited", status: 429, message: "wait" }));
    const view = render(tree());
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const retry = screen.getByRole("button", { name: T.refresh });
    fireEvent.click(retry);
    await act(async () => {
      focusManager.setFocused(false); focusManager.setFocused(true);
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(retry).toHaveAttribute("aria-disabled", "true");
    view.unmount();
  });

  it("describes the busy control and cached chart until a retry succeeds", async () => {
    vi.useFakeTimers(); focusManager.setFocused(true);
    let finish!: (prices: Prices) => void;
    read.mockResolvedValueOnce(sample())
      .mockRejectedValueOnce(new VenueError({ kind: "rate_limited", status: 429, message: "wait" }))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(tree());
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const retry = screen.getByRole("button", { name: T.refresh });
    fireEvent.click(retry);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const chart = screen.getByRole("img");
    expect(retry).toHaveAccessibleDescription(/busy/i);
    expect(chart).toHaveAccessibleDescription(/paused.*busy/i);
    expect(chart).toHaveAccessibleDescription(expect.stringContaining(T.spacing));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(read).toHaveBeenCalledTimes(3);
    expect(chart).toHaveAccessibleDescription(/paused/i);
    await act(async () => { finish(sample()); await vi.advanceTimersByTimeAsync(2); });
    expect(chart).not.toHaveAccessibleDescription(/paused/i);
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
    view.unmount();
  });

  it("holds reconnect during the delay and resumes on focus after hidden polling was skipped", async () => {
    vi.useFakeTimers(); focusManager.setFocused(false);
    read.mockRejectedValueOnce(new VenueError({ kind: "rate_limited", status: 429, message: "wait" }))
      .mockResolvedValue(sample());
    const view = render(tree());
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    await act(async () => {
      onlineManager.setOnline(false); onlineManager.setOnline(true);
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => { focusManager.setFocused(true); await vi.advanceTimersByTimeAsync(2); });
    expect(read).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("img")).toBeVisible();
    view.unmount();
  });

  it("waits longer after a rate limit and polls again while visible", async () => {
    vi.useFakeTimers(); focusManager.setFocused(true);
    read.mockRejectedValue(new VenueError({ kind: "rate_limited", status: 429, message: "wait" }));
    const view = render(tree()); await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValue(sample());
    await act(async () => { await vi.advanceTimersByTimeAsync(30_001); });
    expect(read).toHaveBeenCalledTimes(2); expect(screen.getByRole("img")).toBeInTheDocument();
    view.unmount();
  });
  it("keeps the latest ten rows in details and all returned points in the trace", async () => {
    read.mockResolvedValue({ ...sample(), points: Array.from({ length: 500 }, (_, i) => ({ at: 1759159000000 + i, price: String(i + 1), units: String(i + 1) })) });
    render(tree()); await screen.findByRole("img"); fireEvent.click(screen.getByText(T.details));
    const rows = within(screen.getByRole("table", { name: T.table }));
    expect(rows.getAllByRole("row")).toHaveLength(11);
    expect(rows.getByText("500 USDT")).toBeInTheDocument();
    expect(rows.getByText("491 USDT")).toBeInTheDocument();
    expect(rows.queryByText("490 USDT")).not.toBeInTheDocument();
    expect(screen.getByRole("img").querySelector("polyline")?.getAttribute("points")?.split(" ")).toHaveLength(500);
  });
});
