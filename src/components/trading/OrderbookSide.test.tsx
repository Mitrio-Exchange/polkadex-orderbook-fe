import { afterEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { OrderbookSide } from "./OrderbookSide";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";

/*
 * clickToFill.test.ts proves what a click SHOULD do. This proves the click
 * reaches it.
 *
 * That gap is a defect this repo has shipped before: the Pro order form
 * computed both validation messages and rendered neither, and OFE's favourite
 * star toggled a value nothing had ever called. A tested decision plus an
 * untested wire is indistinguishable from a feature that does nothing.
 */

const BIDS = [
  [1234.5, 10],
  [1200, 5],
];

describe("clicking a row", () => {
  it.each(["up", "down"] as const)("gives %s prices a touch target and a keyboard focus indicator", tone => {
    render(<OrderbookSide rows={BIDS} tone={tone} onPick={vi.fn()} />);
    for (const row of screen.getAllByRole("button")) {
      expect(row).toHaveClass("min-h-[44px]");
      expect(row).toHaveClass("hover:bg-price-highlight", "focus:bg-price-highlight");
      expect(row.className).toMatch(/focus-visible:(ring|outline)/);
    }
  });

  it("gives an exact range a bid label and readable size even without display precision", () => {
    const bound = "0." + "0".repeat(36) + "1";
    render(<OrderbookSide rows={[{ below: bound, amount: "9007199254740993.25" }]}
      tone="up" onPick={vi.fn()} quoteTicker="VQ" />);
    const range = screen.getByRole("group", { name: `Bids below ${bound} VQ` });
    expect(range).toHaveTextContent(`Below ${bound} VQ`);
    expect(range).toHaveTextContent("9,007,199,254,740,993.25");
    expect(range).not.toHaveAttribute("data-book-price");
    expect(range.tabIndex).toBe(-1);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("describes a bid range without a price action and leaves normal bids selectable", async () => {
    const onPick = vi.fn();
    const boundary = ["0.4", "1.25"];
    render(<OrderbookSide
      rows={[boundary, { below: "0.4", amount: "9007199254740993.5" }]}
      tone="up" onPick={onPick} quoteTicker="VQ" pricePlaces={2} sizePlaces={2}
    />);
    const label = screen.getByText("Below 0.4 VQ");
    expect(label).toBeVisible();
    expect(label).toHaveClass("text-up");
    expect(label.className).toEqual(screen.getByRole("button", { name: "Use bid price 0.4 VQ" }).firstElementChild?.className);
    expect(label.closest("button,[data-book-price]")).toBeNull();
    expect(screen.getByText("9,007,199,254,740,993.50")).toBeVisible();
    expect(screen.queryByText("0.00")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.click(label);
    expect(onPick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Use bid price 0.4 VQ" }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(boundary);
  });

  it("wraps long price and size values while preserving the exact selection", async () => {
    const raw = ["9007199254740993.02", "12345678901234567890.1234"];
    const onPick = vi.fn();
    render(<OrderbookSide rows={[raw]} tone="up" onPick={onPick} quoteTicker="VQ" />);
    const row = screen.getByRole("button", { name: "Use bid price 9007199254740993.02 VQ" });
    expect(row).toHaveClass("[overflow-wrap:anywhere]");
    await userEvent.click(row);
    expect(onPick).toHaveBeenCalledWith(raw);
  });

  it("hands the RAW row to the caller, not the rendered text", async () => {
    /*
      THE POINT OF THE WHOLE MODULE. The row shows "1,234.50" because `num()`
      groups thousands. The caller must receive the row itself, so it can take
      the ungrouped value - a comma reaching the engine is a rejected order.
    */
    const onPick = vi.fn();
    render(<OrderbookSide rows={BIDS} tone="up" onPick={onPick} quoteTicker="USDT" />);

    await userEvent.click(screen.getByRole("button", { name: /1234\.5/ }));

    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(BIDS[0]);
  });

  it("renders a real button, so a keyboard can reach it", async () => {
    // A div with onClick looks identical and cannot be tabbed to or pressed
    // with Enter, which on a trading control is a functional gap.
    const onPick = vi.fn();
    render(<OrderbookSide rows={BIDS} tone="up" onPick={onPick} />);

    const rows = screen.getAllByRole("button");
    expect(rows).toHaveLength(2);

    rows[0].focus();
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenCalledWith(BIDS[0]);
  });

  it("names the action for a screen reader, with the ungrouped price", async () => {
    render(<OrderbookSide rows={BIDS} tone="up" onPick={vi.fn()} quoteTicker="USDT" />);
    // "1,234.50 10" announces two numbers and no purpose.
    expect(screen.getByRole("button", { name: "Use bid price 1234.5 USDT" })).toBeTruthy();
  });

  it("distinguishes a bid from an ask in that name", () => {
    render(<OrderbookSide rows={BIDS} tone="down" onPick={vi.fn()} quoteTicker="USDT" />);
    // Every row on this side, not just one: the tone is a property of the side,
    // so a per-row inconsistency would be the interesting failure.
    const names = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names).toHaveLength(2);
    for (const name of names) expect(name).toMatch(/ask price/);
  });

  it("still SHOWS the grouped price to the eye", () => {
    render(<OrderbookSide rows={BIDS} tone="up" onPick={vi.fn()} />);
    // Display and wire differ on purpose; this is the display half.
    expect(screen.getByText("1,234.5")).toBeTruthy();
  });
});

describe("rows that cannot be priced", () => {
  it("renders no button, so there is nothing to press that would do nothing", () => {
    /*
      Learnings 5.8a. A control that responds and achieves nothing is reported
      as broken, twice, and survives two retest rounds. A zero-priced row is not
      a price, so it simply is not a control.
    */
    const onPick = vi.fn();
    render(
      <OrderbookSide
        rows={[
          [0, 10],
          [null, 10],
          [1.5, 10],
        ]}
        tone="up"
        onPick={onPick}
      />
    );
    // Only the third row is pressable.
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("still displays the unpriced rows rather than dropping them", () => {
    // Hiding them would change the shape of the book, which is information.
    const { container } = render(
      <OrderbookSide rows={[[0, 10], [1.5, 10]]} tone="up" onPick={vi.fn()} />
    );
    expect(container.querySelectorAll(".grid-cols-2")).toHaveLength(2);
  });

  it("shows the empty-book placeholder when there are no rows at all", () => {
    render(<OrderbookSide rows={[]} tone="up" onPick={vi.fn()} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByText("-")).toBeTruthy();
  });
});

describe("the figures in each row", () => {
  it("show every price to the tick's places and every size to the lot's, so the columns line up", () => {
    render(<OrderbookSide rows={[[1.02, 1.5], [1.045, 0.25]]} tone="down" onPick={vi.fn()} pricePlaces={3} sizePlaces={3} />);
    for (const text of ["1.020", "1.500", "1.045", "0.250"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("say a missing price is unknown rather than 0", () => {
    render(<OrderbookSide rows={[[undefined, 2]]} tone="up" onPick={vi.fn()} pricePlaces={3} sizePlaces={3} />);
    expect(screen.getByText("2.000")).toBeInTheDocument();
    expect(screen.getByText(UNKNOWN_FIGURE)).toBeInTheDocument();
    expect(screen.queryByText("0.000")).not.toBeInTheDocument();
  });
});

describe("exact book sizes", () => {
  const size = "9007199254740993.000000000000000001";
  const shown = "9,007,199,254,740,993.000000000000000001";

  it.each(["up", "down"] as const)("keeps the %s size in the text and description without changing the action", async tone => {
    const onPick = vi.fn();
    const raw = ["1234.50", size];
    render(<OrderbookSide rows={[raw]} tone={tone} quoteTicker="VQ" onPick={onPick} />);
    const row = screen.getByRole("button", { name: `Use ${tone === "up" ? "bid" : "ask"} price 1234.50 VQ` });
    expect(row.lastElementChild?.textContent).toBe(shown);
    expect(row).toHaveAccessibleDescription(`Size ${shown}`);
    row.focus();
    await userEvent.keyboard("{Enter}");
    expect(onPick).toHaveBeenCalledExactlyOnceWith(raw);
  });

  it("exposes the exact size of a range without making the range selectable", () => {
    render(<OrderbookSide rows={[{ below: "10", amount: size }]} tone="up" onPick={vi.fn()} sizePlaces={2} />);
    const range = screen.getByRole("group", { name: "Bids below 10" });
    expect(range).toHaveAccessibleDescription(`Size ${shown}`);
    expect(range.lastElementChild?.textContent).toBe(shown);
    expect(range.tabIndex).toBe(-1);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("uses lot places as a minimum for tuples, quantities and unpriced rows", () => {
    const { container } = render(<OrderbookSide rows={[
      { price: "1", qty: " 1000.12300 " }, ["2", 1e-7], { price: null, amount: size }, ["3", "0"],
      ["4", "1,234"], ["5", null], ["6", Number.NaN],
    ]} tone="down" onPick={vi.fn()} sizePlaces={2} />);
    const sizes = Array.from(container.querySelectorAll(".grid-cols-2"), row => row.lastElementChild?.textContent);
    expect(sizes).toEqual(["1,000.12300", "0.0000001", shown, "0.00", UNKNOWN_FIGURE, UNKNOWN_FIGURE, UNKNOWN_FIGURE]);
    expect(screen.getAllByRole("button")).toHaveLength(6);
  });

  it.each([NaN, -1, 1.5, 39])("ignores an invalid lot precision (%s) without falling back to a float", sizePlaces => {
    render(<OrderbookSide rows={[["1", size]]} tone="up" sizePlaces={sizePlaces} onPick={vi.fn()} />);
    expect(screen.getByRole("button").lastElementChild?.textContent).toBe(shown);
  });
});

it.each(["up", "down"] as const)("keeps the %s price distinct from its inset keyboard outline", tone => {
  render(<OrderbookSide rows={BIDS} tone={tone} onPick={vi.fn()} />);
  for (const button of screen.getAllByRole("button")) {
    expect(button.querySelector(".text-" + tone)).toBeVisible();
    expect.soft(button).toHaveClass("trade-focus-inset", "focus-visible:outline");
    expect.soft(button).not.toHaveClass("focus-visible:ring-accent-2");
  }
});

describe("overflow at the edges of the price list", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(["up", "down"] as const)("describes a single clipped %s size without implying another order", tone => {
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(264);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(360);
    const size = "9007199254740993.000000000000000001";
    const side = tone === "up" ? "bids" : "asks";
    render(<OrderbookSide rows={[["100", size]]} tone={tone} onPick={vi.fn()} />);
    const row = screen.getByRole("button");
    expect(row).toHaveAccessibleDescription("Size 9,007,199,254,740,993.000000000000000001");
    expect.soft(screen.queryByText(/more (bids|asks)/i)).toBeNull();
    expect(screen.getByText(`Scroll ${side} ${tone === "up" ? "down" : "up"}`)).toBeVisible();
    fireEvent.scroll(row.closest(".overflow-y-auto")!, { target: { scrollTop: tone === "up" ? 96 : -96 } });
    expect(screen.getByText(`Scroll ${side} ${tone === "up" ? "up" : "down"}`)).toBeVisible();
    expect(screen.queryByText(/more (bids|asks)/i)).toBeNull();
  });

  it.each([
    ["up", "bids", 1, "down", "up"],
    ["down", "asks", -1, "up", "down"],
  ] as const)("shows the hidden side of %s on scroll, resize and refreshed rows", (tone, side, sign, near, far) => {
    let content = 528;
    let height = 264;
    let notify = () => {};
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(update: () => void) { notify = update; }
      observe = observe;
      disconnect = disconnect;
    });
    vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(() => height);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(() => content);
    const onPick = vi.fn();
    const { rerender, unmount } = render(<OrderbookSide rows={BIDS} tone={tone} onPick={onPick} />);
    const row = screen.getAllByRole("button")[0];
    const list = row.closest(".overflow-y-auto")!;
    const cue = screen.getByText(`Scroll ${side} ${near}`);
    expect(cue).toBeVisible();
    expect(cue.closest('[aria-live="polite"]')).not.toBeNull();
    expect(list.contains(cue)).toBe(false);
    expect(observe).toHaveBeenCalledWith(list);
    expect(observe).toHaveBeenCalledWith(row.parentElement);

    const scroll = (distance: number) => fireEvent.scroll(list, { target: { scrollTop: sign * distance } });
    scroll(-12);
    expect(cue).toHaveTextContent(`Scroll ${side} ${near}`);
    scroll(60);
    expect(cue).toHaveTextContent(`Scroll ${side} both ways`);
    scroll(263.75);
    expect(cue).toHaveTextContent(`Scroll ${side} ${far}`);
    scroll(280);
    expect(cue).toHaveTextContent(`Scroll ${side} ${far}`);
    height = 528;
    act(notify);
    // Keep the live region mounted and accessible so subsequent content
    // changes can be announced even after the current levels fit.
    expect(cue).toBeInTheDocument();
    expect(cue).toBeEmptyDOMElement();
    expect(cue).not.toHaveClass("empty:hidden");
    expect(screen.queryByText(/Scroll (asks|bids)/)).toBeNull();
    height = 264;
    list.scrollTop = 0;
    act(notify);
    expect(screen.getByText(`Scroll ${side} ${near}`)).toBeVisible();

    content = 88;
    rerender(<OrderbookSide rows={[["2", "1"], ["1", "1"]]} tone={tone} onPick={onPick} />);
    act(notify);
    expect(screen.queryByText(/Scroll (asks|bids)/)).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});

it("sizes selectable, unpriced and range rows against the same book column", () => {
  const { container } = render(<OrderbookSide tone="up" quoteTicker="VQ" onPick={vi.fn()}
    rows={[["100", "1"], [null, "2"], { below: "10", amount: "3" }]} />);
  const rows = container.querySelectorAll(".book-levels > .grid-cols-2");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toBe(screen.getByRole("button"));
  expect(rows[1]).toHaveTextContent(UNKNOWN_FIGURE);
  expect(rows[2]).toBe(screen.getByRole("group"));
  for (const row of rows) {
    expect(row).toHaveClass("mono");
    expect(row.lastElementChild).toHaveClass("text-right");
  }
});
