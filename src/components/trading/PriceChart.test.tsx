import { Profiler } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CHART_COPY, INITIAL_BARS, type Bar } from "@/lib/chart/udf";

/*
 * The wiring. lib/chart/udf.test.ts proves what the chart SHOULD do with a
 * reply; this proves the reply reaches the library, the states reach the
 * screen, and a failed refresh does not take a good chart down.
 *
 * The library is mocked because jsdom has no canvas. What is asserted is the
 * data handed to it, which is the part this component owns.
 */

const chartOptions = vi.fn<(options: { layout: { fontSize?: number } }) => void>();
const setData = vi.fn();
const applySeries = vi.fn();
const fitContent = vi.fn();
const setVisibleLogicalRange = vi.fn();
const remove = vi.fn();

vi.mock("lightweight-charts", async importOriginal => ({
  ...await importOriginal<typeof import("lightweight-charts")>(),
  createChartEx: (_container: HTMLElement, _axis: unknown, options: Parameters<typeof chartOptions>[0]) => {
    chartOptions(options);
    return {
      addCandlestickSeries: () => ({ setData, applyOptions: applySeries }),
      applyOptions: vi.fn(),
      timeScale: () => ({ fitContent, setVisibleLogicalRange }),
      remove,
    };
  },
}));

type Reply =
  | { kind: "bars"; bars: Bar[]; dropped: number; status: number | null }
  | { kind: "empty"; status: number | null }
  | { kind: "unlisted"; status: number | null }
  | { kind: "error"; message: string; status: number | null };

const fetchHistory = vi.fn<(a: { resolution: string; fromMs: number; toMs: number }) => Promise<Reply>>();
let configured = true;

vi.mock("@/lib/chart/datafeed", () => ({
  chartConfigured: () => configured,
  fetchHistory: (a: { resolution: string; fromMs: number; toMs: number }) => fetchHistory(a),
}));

import { PriceChart } from "./PriceChart";

const T = 1_758_470_400;
const bars = (n: number, close = 2): Bar[] =>
  Array.from({ length: n }, (_, i) => ({
    time: T + i * 3600, open: 1, high: 3, low: 0.5, close, volume: 1,
  }));

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.clearAllMocks();
  fetchHistory.mockReset();
  configured = true;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => vi.useRealTimers());

describe("first load", () => {
  it("shows loading, then hands the bars to the chart", async () => {
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(3), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    expect(screen.getByText(CHART_COPY.loading)).toBeTruthy();

    await flush();
    expect(screen.queryByText(CHART_COPY.loading)).toBeNull();
    const last = setData.mock.calls.at(-1)?.[0];
    expect(last).toHaveLength(3);
    // Seconds go to the library unchanged - it takes UTC seconds.
    expect(last[0]).toMatchObject({ time: T, open: 1, high: 3, low: 0.5, close: 2 });
  });

  it("enlarges the price and time axes at double text without changing the candles", async () => {
    const root = document.documentElement;
    const originalSize = root.style.fontSize;
    try {
      root.style.fontSize = "32px";
      fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(3, 2.125), dropped: 0, status: 200 });
      render(<PriceChart marketName="WETH/USDT" />);
      await flush();
      expect(setData.mock.calls.at(-1)?.[0][2]).toMatchObject({ time: T + 7200, close: 2.125 });
      // Both axes use the same canvas font. The library defaults to 12px.
      const { layout } = chartOptions.mock.calls[0][0];
      expect(layout.fontSize ?? 12).toBeGreaterThanOrEqual(24);
    } finally {
      root.style.fontSize = originalSize;
    }
  });

  it("sets a price precision that shows a low-priced pair moving", async () => {
    const cheap = bars(2).map((b) => ({ ...b, open: 0.00012, high: 0.00013, low: 0.00011, close: 0.00012 }));
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: cheap, dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const opts = applySeries.mock.calls.map((c) => c[0]).filter((o) => o?.priceFormat).at(-1);
    expect(opts.priceFormat.precision).toBeGreaterThanOrEqual(7);
  });

  it("says FAILED, not empty, when the first load fails - and retries on demand", async () => {
    // Engineering rule 3: "No trades yet" over a chart that could not load is
    // a false claim about the market.
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "[chart] HTTP 500", status: 500 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();

    expect(screen.getByRole("alert").textContent).toBe(CHART_COPY.failed);
    expect(screen.queryByText(CHART_COPY.empty)).toBeNull();
    // The technical detail goes to the console, not the trader.
    expect(screen.queryByText(/HTTP 500/)).toBeNull();

    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    await userEvent.click(screen.getByRole("button", { name: CHART_COPY.retry }));
    await flush();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says empty, with the next step, for a market with no trades", async () => {
    fetchHistory.mockResolvedValueOnce({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(screen.getByText(CHART_COPY.empty)).toBeTruthy();
  });

  it("makes no request for a market it cannot express", async () => {
    render(<PriceChart marketName="8-6" />);
    await flush();
    expect(fetchHistory).not.toHaveBeenCalled();
    expect(screen.getByText(CHART_COPY.unsupported)).toBeTruthy();
  });

  it("explains itself on a build with no feed, and makes no request", async () => {
    configured = false;
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(fetchHistory).not.toHaveBeenCalled();
    expect(screen.getByText(CHART_COPY.unconfigured)).toBeTruthy();
  });
});

describe("intervals", () => {
  it("offers exactly the four the feed serves, and refetches on change", async () => {
    fetchHistory.mockResolvedValue({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();

    expect(screen.getByRole("img", { name: "Price chart for WETH/USDT. Each bar covers 1h." })).toBeVisible();
    const group = screen.getByRole("group", { name: "Candle interval" });
    const labels = Array.from(group.querySelectorAll("button")).map((b) => b.textContent);
    expect(labels).toEqual(["1m", "5m", "1h", "1D"]);

    await userEvent.click(screen.getByRole("button", { name: "1D" }));
    await flush();
    expect(screen.getByRole("img", { name: "Price chart for WETH/USDT. Each bar covers 1D." })).toBeVisible();
    expect(fetchHistory.mock.calls.at(-1)?.[0].resolution).toBe("1D");
    expect(screen.getByRole("button", { name: "1D" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("polling", () => {
  it("retries the full price window after an initial failure before claiming no trades", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "unavailable", status: 500 })
      .mockResolvedValueOnce({ kind: "empty", status: 200 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent(CHART_COPY.failed);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const recovery = fetchHistory.mock.calls[1][0];
    expect(recovery.toMs - recovery.fromMs).toBe(INITIAL_BARS * 3_600_000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(CHART_COPY.empty)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const poll = fetchHistory.mock.calls[2][0];
    expect(poll.toMs - poll.fromMs).toBe(2 * 3_600_000);
    expect(screen.getByRole("img")).toBeVisible();
  });

  it("says a market the feed does not list has no history, and stops asking", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValue({ kind: "unlisted", status: 404 });
    const view = render(<PriceChart marketName="UNIT/VQ" />);
    await flush();
    expect(screen.getByText(CHART_COPY.unsupported)).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Price history cannot be shown for this market.");
    // Nothing is wrong with the connection, and trying again cannot help.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: CHART_COPY.retry })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
    document.dispatchEvent(new Event("visibilitychange"));
    await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
    expect(fetchHistory).toHaveBeenCalledTimes(1);
    view.rerender(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(fetchHistory).toHaveBeenCalledTimes(2);
  });

  it("keeps the candles and keeps asking if a listed market goes missing", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "unlisted", status: 404 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(3), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.getByRole("img")).toBeVisible();
    expect(screen.getByText(CHART_COPY.stale)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByText(CHART_COPY.stale)).toBeNull();
    expect(fetchHistory).toHaveBeenCalledTimes(3);
  });

  it("withdraws an empty claim when the next read fails and recovers on a good read", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "empty", status: 200 })
      .mockResolvedValueOnce({ kind: "error", message: "HTTP 500", status: 500 })
      .mockResolvedValueOnce({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(screen.getByText(CHART_COPY.empty)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByText(CHART_COPY.empty)).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(CHART_COPY.failed);
    expect(screen.getByRole("button", { name: CHART_COPY.retry })).toBeEnabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(CHART_COPY.empty)).toBeVisible();
  });

  it("clears a stale warning after a successful empty update without dropping history", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "error", message: "HTTP 500", status: 500 })
      .mockResolvedValueOnce({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.getByText(CHART_COPY.stale)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByText(CHART_COPY.stale)).toBeNull();
    expect(screen.getByRole("img")).toBeVisible();
    expect(setData.mock.calls.at(-1)?.[0]).toHaveLength(2);
  });

  it("frames the first recovered history once and retains the original range on repeated failures", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "timeout", status: null })
      .mockResolvedValueOnce({ kind: "error", message: "offline", status: null })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(3), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(4), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    const recovery = fetchHistory.mock.calls[2][0];
    expect(recovery.toMs - recovery.fromMs).toBe(INITIAL_BARS * 3_600_000);
    expect(fitContent).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(setData.mock.lastCall?.[0]).toHaveLength(4);
    expect(fitContent).toHaveBeenCalledTimes(1);
  });

  it("respects initial rate limits on return to the tab and backs off repeated refusals", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValue({ kind: "error", message: "busy", status: 429 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(119_999);
    });
    expect(fetchHistory).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(fetchHistory).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(179_999); });
    expect(fetchHistory).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(fetchHistory).toHaveBeenCalledTimes(3);
  });

  it("rechecks full history after a gap wider than a poll window", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValue({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const start = Date.now();
    vi.setSystemTime(start + 3 * 3_600_000);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const recovery = fetchHistory.mock.calls[1][0];
    expect(recovery.toMs - recovery.fromMs).toBe(INITIAL_BARS * 3_600_000);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const normal = fetchHistory.mock.calls[2][0];
    expect(normal.toMs - normal.fromMs).toBe(2 * 3_600_000);
  });

  it("offers another market instead of an impossible longer interval on daily history", async () => {
    fetchHistory.mockResolvedValue({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await userEvent.click(screen.getByRole("button", { name: "1D" }));
    await flush();
    expect(screen.queryByText(/longer interval/i)).toBeNull();
    expect(screen.getByText(/another market/i)).toBeVisible();
  });

  it("merges a poll into the chart and does not wipe it when a poll fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(3), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();

    // A failed refresh: the chart must stay, with a quiet note.
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "[chart] timeout", status: null });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(setData.mock.calls.at(-1)?.[0]).toHaveLength(3);
    expect(screen.getByText(CHART_COPY.stale)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();

    // A good refresh brings a new bar and clears the note.
    const next = { ...bars(1)[0], time: T + 3 * 3600 };
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: [next], dropped: 0, status: 200 });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(setData.mock.calls.at(-1)?.[0]).toHaveLength(4);
    expect(screen.queryByText(CHART_COPY.stale)).toBeNull();
  });

  it("does not poll while the tab is hidden", async () => {
    /*
      The feed's 100k-a-month cap is shared by everyone. A background tab left
      open overnight would otherwise spend a noticeable slice of it.
    */
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchHistory.mockResolvedValue({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const afterFirstLoad = fetchHistory.mock.calls.length;

    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
    expect(fetchHistory.mock.calls.length).toBe(afterFirstLoad);
    visibility.mockRestore();
  });

  it("stops polling when unmounted, even with a request IN FLIGHT", async () => {
    /*
      The case that matters. Clearing the timer handles an idle poller; it does
      nothing for a request already sent. That reply arrives after unmount, and
      without the stopped flag it schedules the next poll - so a market the user
      navigated away from keeps polling forever, spending the shared cap.

      The first version of this test unmounted between polls, and passed with
      the stopped flag deleted. It was testing the timer, not the flag.
    */
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    const { unmount } = render(<PriceChart marketName="WETH/USDT" />);
    await flush();

    let release!: (r: Reply) => void;
    fetchHistory.mockImplementationOnce(() => new Promise<Reply>((r) => { release = r; }));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const callsWithPollInFlight = fetchHistory.mock.calls.length;

    unmount();
    fetchHistory.mockResolvedValue({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    await act(async () => { release({ kind: "bars", bars: bars(2), dropped: 0, status: 200 }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });

    expect(fetchHistory.mock.calls.length).toBe(callsWithPollInFlight);
    expect(remove).toHaveBeenCalled();
  });
});

describe("reported candle coverage", () => {
  it("names the first reported time and inserts a blank mark for a missing run", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const data = bars(4);
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: [data[0], data[3]], dropped: 0, status: 200 });
    const { container } = render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(container.querySelector("time")).toHaveAttribute("datetime", new Date(T * 1000).toISOString());
    expect(screen.getByText("First price shown (UTC)")).toBeVisible();
    expect(screen.getByText("Gaps mark times with no price report.")).toBeVisible();
    expect(setData.mock.lastCall?.[0].map((row: {time:number}) => row.time)).toEqual([T, T + 3600, T + 3 * 3600]);
    expect(setData.mock.lastCall?.[0][1]).toEqual({ time: T + 3600 });

    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: data.slice(1, 3), dropped: 0, status: 200 });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByText("Gaps mark times with no price report.")).toBeNull();
    expect(setData.mock.lastCall?.[0]).toHaveLength(4);
    expect(setData.mock.lastCall?.[0][1]).toMatchObject({ time: T + 3600, close: 2 });
  });

  it("measures gaps with the selected interval and bounds work across long breaks", async () => {
    const data = bars(2);
    fetchHistory.mockResolvedValue({ kind: "bars", bars: [data[0], { ...data[1], time: T + 3600 * 24 * 60 }], dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await userEvent.click(screen.getByRole("button", { name: "1D" }));
    await flush();
    const rows = setData.mock.lastCall?.[0];
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual({ time: T + 86400 });
  });
});

describe("chart access", () => {
  it("announces loading with price history context", async () => {
    fetchHistory.mockResolvedValue({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    expect(screen.getByRole("status")).toHaveTextContent(CHART_COPY.loading);
    await flush();
  });

  it("announces an empty period", async () => {
    fetchHistory.mockResolvedValue({ kind: "empty", status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    expect(screen.getByRole("status")).toHaveTextContent(CHART_COPY.empty);
  });

  it("announces a paused chart alongside the last good prices", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "error", message: "offline", status: null });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.getByRole("img")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(CHART_COPY.stale);
  });

  it("returns keyboard focus to the selected interval on retry", async () => {
    fetchHistory.mockResolvedValue({ kind: "error", message: "offline", status: null });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const daily = screen.getByRole("button", { name: "1D" });
    await userEvent.click(daily);
    await flush();
    fetchHistory.mockResolvedValue({ kind: "empty", status: 200 });
    screen.getByRole("button", { name: CHART_COPY.retry }).focus();
    await userEvent.keyboard("{Enter}");
    await flush();
    expect(screen.getByText(CHART_COPY.emptyDaily)).toBeVisible();
    expect(daily).toHaveFocus();
  });
});

describe("automatic retry focus", () => {
  it.each([true, false])("preserves the chart keyboard position when retry has focus: %s", async (focused) => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "offline", status: null })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    render(<><PriceChart marketName="WETH/USDT" /><button>Elsewhere</button></>);
    await flush();
    const other = screen.getByRole("button", { name: "Elsewhere" });
    const retry = screen.getByRole("button", { name: CHART_COPY.retry });
    (focused ? retry : other).focus();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.getByRole("img")).toBeVisible();
    expect(focused ? screen.getByRole("button", { name: "1h" }) : other).toHaveFocus();
  });
});

describe("price feed recovery guidance", () => {
  it("explains a busy feed and waits for automatic retry without blaming the connection", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "error", message: "private diagnostic", status: 429 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const warning = screen.getByRole("alert");
    expect(warning).toHaveTextContent(/price.*busy/i);
    expect(warning).toHaveTextContent(/we will try again for you/i);
    expect(warning).not.toHaveTextContent(/connection|private diagnostic/i);
    expect(screen.queryByRole("button", { name: CHART_COPY.retry })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(119_999); });
    expect(fetchHistory).toHaveBeenCalledOnce();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByRole("img")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps earlier prices visible with a busy update warning until prices return", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "error", message: "slow down", status: 429 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(3), dropped: 0, status: 200 });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.getByRole("img")).toBeVisible();
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent(/busy/i);
    expect(notice).toHaveTextContent(/paused/i);
    expect(screen.getByRole("img")).toHaveAccessibleDescription(/paused.*busy/i);
    expect(notice).toHaveTextContent(/we will try again for you/i);
    expect.soft(notice).toHaveClass("text-xs");
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(notice).not.toBeInTheDocument();
    expect(setData.mock.lastCall?.[0]).toHaveLength(3);
  });

  it("describes an ordinary connection failure at the retry button", async () => {
    fetchHistory.mockResolvedValue({ kind: "error", message: "offline", status: null });
    render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    const retry = screen.getByRole("button", { name: CHART_COPY.retry });
    expect(retry).toHaveAccessibleDescription(CHART_COPY.failed);
    expect(retry).toHaveClass("trade-focus");
    expect(retry).toBeEnabled();
  });
});

it("keeps the remaining busy delay when switching candle intervals", async () => {
  vi.useFakeTimers();
  fetchHistory.mockResolvedValueOnce({ kind: "error", message: "busy", status: 429 })
    .mockResolvedValue({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
  render(<PriceChart marketName="WETH/USDT" />);
  await flush();
  await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
  act(() => screen.getByRole("button", { name: "1D" }).click());
  await flush();
  expect(fetchHistory).toHaveBeenCalledOnce();
  expect(screen.getByRole("alert")).toHaveTextContent(/busy/i);
  await act(async () => { await vi.advanceTimersByTimeAsync(74_999); });
  expect(fetchHistory).toHaveBeenCalledOnce();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(fetchHistory).toHaveBeenCalledTimes(2);
  expect(fetchHistory.mock.lastCall?.[0].resolution).toBe("1D");
  expect(screen.getByRole("img")).toBeVisible();
  act(() => screen.getByRole("button", { name: "1m" }).click());
  expect(fetchHistory).toHaveBeenCalledTimes(3);
});

it("moves focus off manual retry when a background poll becomes rate limited", async () => {
  vi.useFakeTimers();
  fetchHistory.mockResolvedValueOnce({ kind: "error", message: "offline", status: null })
    .mockResolvedValueOnce({ kind: "error", message: "limited", status: 429 })
    .mockResolvedValueOnce({ kind: "error", message: "offline", status: null });
  render(<PriceChart marketName="WETH/USDT" />);
  await flush();
  screen.getByRole("button", { name: CHART_COPY.retry }).focus();
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(screen.getByRole("button", { name: "1h" })).toHaveFocus();
  expect(screen.queryByRole("button", { name: CHART_COPY.retry })).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
  expect(screen.getByRole("button", { name: CHART_COPY.retry })).toHaveAccessibleDescription(CHART_COPY.failed);
});

it("preserves repeated refusal backoff across interval changes", async () => {
  vi.useFakeTimers();
  fetchHistory.mockResolvedValue({ kind: "error", message: "limited", status: 429 });
  render(<PriceChart marketName="WETH/USDT" />);
  await flush();
  act(() => screen.getByRole("button", { name: "1D" }).click());
  await act(async () => { await vi.advanceTimersByTimeAsync(299_999); });
  expect(fetchHistory).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(fetchHistory).toHaveBeenCalledTimes(3);
});

it("identifies the current chart read, retry panel and price coverage for notice placement", async () => {
  fetchHistory.mockResolvedValueOnce({ kind: "error", status: 503, message: "offline" });
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
  render(<PriceChart marketName="Unit/VQ" />);
  const chart = screen.getByText(CHART_COPY.loading).closest("[data-price-chart]");
  expect.soft(chart).toHaveAttribute("data-price-chart", "loading");
  await flush();
  const retry = screen.getByRole("button", { name: CHART_COPY.retry });
  expect.soft(chart).toHaveAttribute("data-price-chart", "failed");
  expect.soft(retry.closest("[data-chart-retry]")).toContainElement(screen.getByRole("alert"));
  await userEvent.click(retry);
  await flush();
  expect.soft(chart).toHaveAttribute("data-price-chart", "ready");
  expect.soft(document.querySelector("[data-chart-coverage]")).toContainElement(document.querySelector("time"));
  const user = userEvent.setup();
  const interval = screen.getByRole("button", { name: "1h" });
  expect(interval).toHaveFocus();
  const closes = screen.getByText(CHART_COPY.closes);
  closes.focus();
  await user.click(closes);
  const prices = screen.getByRole("region", { name: /Unit\/VQ.*1h/ });
  await user.tab();
  expect(prices).toHaveFocus();
  expect(prices).toHaveTextContent(CHART_COPY.start);
  expect(prices.querySelector("time")).toHaveAttribute("datetime", "2025-09-21T17:00:00.000Z");
  await user.tab({ shift: true });
  expect(closes).toHaveFocus();
  await user.click(closes);
  expect(screen.queryByRole("region", { name: /Unit\/VQ.*1h/ })).toBeNull();
  expect(interval).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("img")).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
});

describe("readable chart references", () => {
  it("lists only reported candle starts and closes in the selected market and interval", async () => {
    const hourly = bars(4);
    const tiny = { ...hourly[3], open: 1e-8, low: 1e-8, high: 2e-8, close: 1.25e-8 };
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: [hourly[0], tiny], dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(1, 1.23456789), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "empty", status: 200 });
    const view = render(<PriceChart marketName="WETH/USDT" />);
    await flush();
    await userEvent.click(screen.getByText("Candle closes"));
    const list = screen.getByRole("region", { name: /WETH\/USDT.*1h/ });
    expect(list).toHaveTextContent("Start (UTC)");
    expect([...list.querySelectorAll("time")].map(el => el.dateTime)).toEqual(
      [T + 10800, T].map(t => new Date(t * 1000).toISOString())
    );
    expect([...list.querySelectorAll("dd")].map(el => el.textContent)).toEqual(["0.0000000125 USDT", "2 USDT"]);
    await userEvent.click(screen.getByRole("button", { name: "1D" }));
    await flush();
    expect(screen.queryByText("0.0000000125 USDT")).toBeNull();
    const control = screen.getByText("Candle closes");
    if (!control.closest("details")?.open) await userEvent.click(control);
    expect(screen.getByRole("region", { name: /WETH\/USDT.*1D/ })).toHaveTextContent("1.23456789 USDT");
    view.rerender(<PriceChart marketName="UNIT/VQ" />);
    await flush();
    expect(screen.queryByText("Candle closes")).toBeNull();
    expect(screen.queryByText("1.23456789 USDT")).toBeNull();
  });

  it("keeps the paused read associated and updates the same candle on recovery", async () => {
    vi.useFakeTimers();
    fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(1), dropped: 0, status: 200 })
      .mockResolvedValueOnce({ kind: "error", message: "offline", status: null })
      .mockResolvedValueOnce({ kind: "bars", bars: bars(1, 2.25), dropped: 0, status: 200 });
    render(<PriceChart marketName="UNIT-VQ" />);
    await flush();
    screen.getByText("Candle closes").click();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    const list = screen.getByRole("region", { name: /UNIT-VQ.*1h/ });
    expect(list).toHaveAccessibleDescription(CHART_COPY.stale);
    expect(list).toHaveTextContent("2 VQ");
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(list).not.toHaveAttribute("aria-describedby");
    expect(list.querySelectorAll("dd")).toHaveLength(1);
    expect(list).toHaveTextContent("2.25 VQ");
    expect(fitContent).toHaveBeenCalledTimes(1);
  });
});

it("never presents a ready chart from the previous pair or interval, even before effects run", async () => {
  const readyNames: string[] = [];
  const price = (market: string) => (
    <Profiler id="chart" onRender={() => {
      const chart = document.querySelector('[data-price-chart="ready"] [role="img"]');
      if (chart) readyNames.push(chart.getAttribute("aria-label") ?? "");
    }}>
      <PriceChart marketName={market} />
    </Profiler>
  );
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
    .mockResolvedValueOnce({ kind: "bars", bars: bars(1, 2.5), dropped: 0, status: 200 })
    .mockResolvedValueOnce({ kind: "empty", status: 200 });
  const view = render(price("WETH/USDT"));
  await flush();
  expect(readyNames.at(-1)).toContain("WETH/USDT");
  readyNames.length = 0;
  view.rerender(price("UNIT/VQ"));
  await flush();
  expect.soft(readyNames).toHaveLength(1);
  expect(readyNames.at(-1)).toContain("UNIT/VQ");
  readyNames.length = 0;
  await userEvent.click(screen.getByRole("button", { name: "1D" }));
  await flush();
  expect(readyNames).toEqual([]);
});

it("keeps the visible time range on text changes and allows panning past the latest candle", async () => {
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(30), dropped: 0, status: 200 });
  render(<PriceChart marketName="UNIT/VQ" />);
  await flush();
  const options = chartOptions.mock.calls[0][0];
  expect(options).toMatchObject({ timeScale: { lockVisibleTimeRangeOnResize: true } });
  expect(options).not.toMatchObject({ timeScale: { fixRightEdge: true } });
  expect(fitContent).toHaveBeenCalledTimes(1);
});

it("reserves space for the chart attribution below the lowest candle", async () => {
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
  render(<PriceChart marketName="UNIT/VQ" />);
  await flush();
  // At the minimum plot height, 25% keeps the 32px mark clear of the wick.
  expect(chartOptions.mock.calls[0][0]).toMatchObject({
    rightPriceScale: { scaleMargins: { bottom: 0.25 } },
  });
});

it("omits partial price ticks at the edges of a short chart", async () => {
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 });
  render(<PriceChart marketName="UNIT/VQ" />);
  await flush();
  expect(chartOptions.mock.calls[0][0]).toMatchObject({ rightPriceScale: { entireTextOnly: true } });
});

it("centres two adjacent candles on first load without resetting a chosen range on refresh", async () => {
  vi.useFakeTimers();
  fetchHistory.mockResolvedValueOnce({ kind: "bars", bars: bars(2), dropped: 0, status: 200 })
    .mockResolvedValueOnce({ kind: "bars", bars: bars(2, 2.25), dropped: 0, status: 200 });
  render(<PriceChart marketName="UNIT/VQ" />);
  await flush();
  expect(setVisibleLogicalRange).toHaveBeenCalledWith({ from: -0.5, to: 1.5 });
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(setData.mock.lastCall?.[0][1].close).toBe(2.25);
  expect(setVisibleLogicalRange).toHaveBeenCalledTimes(1);
  expect(fitContent).not.toHaveBeenCalled();
  const { timeScale } = chartOptions.mock.calls[0][0] as { timeScale?: Record<string, unknown> };
  expect(timeScale?.fixLeftEdge).not.toBe(true);
  expect(timeScale?.fixRightEdge).not.toBe(true);
});
