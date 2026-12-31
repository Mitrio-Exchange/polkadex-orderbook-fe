import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SHELL } from "@/copy/shell";
import { LIST_STATE } from "@/copy/listState";
import { DEMO } from "@/copy/demo";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { HOME } from "@/copy/home";
import { DAY_FIGURES } from "@/copy/dayFigures";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";

import { BRAND, CHAIN } from "@/config/brand";
import { Markets } from "./Markets";

/*
 * The markets list's 24-hour columns (issue #52). The venue's ticker carries no
 * 24-hour figures yet, so the 24h and Volume columns held a hyphen on every row:
 * a table of blanks that reads as broken. When no market has either figure, the
 * list drops both columns and says once why.
 */
const data = vi.hoisted(() => ({ toggle: vi.fn(), retry: vi.fn(), loading: false, list: [] as unknown[], failed: false, tickerLoading: false, tickersRead: 2 }));
const market = (id: string, name: string, extra: object) => ({
  id, name, baseAsset: { id, ticker: name.split("/")[0] }, quoteAsset: { id: "q", ticker: name.split("/")[1] }, last: 0.5, ...extra,
});

vi.mock("@orderbook/core/hooks", () => ({ useMarkets: () => ({ list: data.list, loading: data.loading, isError: data.failed, retryMarkets: data.retry, tickerLoading: data.tickerLoading, tickersRead: data.tickersRead }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ onUserFavoriteMarketPush: data.toggle }) }));
vi.mock("@/lib/onboarding/useTourFacts", () => ({
  useTourFacts: () => ({ isConnected: true, hasTradingAccount: true, hasBalance: true, hasTraded: true }),
}));
vi.mock("@/lib/onboarding/connectCta", () => ({ bodyConnectCta: () => "none" }));
vi.mock("@/components/onboarding/TourCard", () => ({ TourCard: () => null }));
vi.mock("@/components/onboarding/ConnectPrompt", () => ({ ConnectPrompt: () => null }));

const open = () => render(<MemoryRouter><Markets /></MemoryRouter>);

beforeEach(() => {
  data.list = [];
  data.toggle.mockClear();
  data.retry.mockReset().mockResolvedValue(undefined);
  data.loading = false;
  data.failed = false;
  data.tickerLoading = false;
  data.tickersRead = 2;
});

describe("the markets list's 24-hour columns (issue #52)", () => {
  it("drops the 24h and Volume columns and says once why, when no market has either figure", () => {
    data.list = [
      market("a", "Unit/VQ", { volume: null, price_change_percent_num: Number.NaN }),
      market("b", "Other/VQ", { volume: null, price_change_percent_num: Number.NaN }),
    ];
    open();
    expect(screen.getByText(DAY_FIGURES.notYet)).toBeInTheDocument();
    expect(screen.queryByText("24h")).toBeNull();
    expect(screen.queryByText("Volume")).toBeNull();
    expect(screen.queryAllByText(UNKNOWN_FIGURE)).toHaveLength(0);
    // The rows and their last prices are still there.
    expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeInTheDocument();
    expect(screen.getAllByText("0.5")).toHaveLength(2);
  });

  it.each([false, true])("keeps Last exact and breakable between digit groups with daily data %s", daily => {
    const prices = [
      { name: "Unit/VQ", last: "9007199254740993.000001", groups: ["9,", "007,", "199,", "254,", "740,", "993.", "000", "001"] },
      { name: "Small/VQ", last: "0.0000001234", groups: ["0.", "000", "000", "123", "4"] },
      { name: "Zero/VQ", last: "0", groups: ["0"] },
      { name: "Other/VQ", last: null, groups: [UNKNOWN_FIGURE] },
    ];
    data.list = prices.map(({ name, last }, i) => market("local:" + i, name, {
      last, ...(daily ? { volume: 100, price_change_percent_num: 1 } : {}),
    }));
    open();
    const rows = screen.getAllByRole("row");
    expect(within(rows[0]).getAllByRole("columnheader")[1]).toHaveTextContent(DAY_FIGURES.last);
    prices.forEach(({ name, groups }, i) => {
      const row = within(rows[i + 1]);
      expect(row.getByRole("button", { name })).toBeVisible();
      const last = row.getAllByRole("cell")[1];
      expect(last).toHaveAttribute("data-label", DAY_FIGURES.last);
      expect(last.textContent).toBe(groups.join(""));
      expect.soft(last).toHaveAccessibleName(groups.join(""));
      // Narrow cells are grids with a generated label. Keep the entire price in one grid item.
      expect.soft(last.childElementCount).toBe(1);
      const nodes = Array.from(last.firstElementChild!.childNodes);
      expect(nodes.map(n => n.nodeName)).toEqual(groups.flatMap((_, i) => i ? ["WBR", "#text"] : ["#text"]));
      expect(nodes.filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent)).toEqual(groups);
    });
  });

  it("keeps both columns when the venue sends the figures, and a hyphen only for the market without them", () => {
    data.list = [
      market("a", "Unit/VQ", { volume: 1234, price_change_percent_num: 1.5 }),
      market("b", "Other/VQ", { volume: null, price_change_percent_num: Number.NaN }),
    ];
    open();
    expect(screen.getByText("24h")).toBeInTheDocument();
    expect(screen.getByText("Volume")).toBeInTheDocument();
    expect(screen.getByText("+1.50%")).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getAllByText(UNKNOWN_FIGURE)).toHaveLength(2);
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
  });

  it("keeps the columns while a search shows only a market without the figures, because the venue still sends them", async () => {
    data.list = [
      market("a", "Unit/VQ", { volume: 1234, price_change_percent_num: 1.5 }),
      market("b", "Other/VQ", { volume: null, price_change_percent_num: Number.NaN }),
    ];
    open();
    await userEvent.type(screen.getByRole("textbox"), "Other");
    expect(screen.queryByRole("button", { name: "Unit/VQ" })).toBeNull();
    expect(screen.getByText("24h")).toBeInTheDocument();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
  });

  const blank = () => [
    market("a", "Unit/VQ", { volume: null, price_change_percent_num: Number.NaN }),
    market("b", "Other/VQ", { volume: null, price_change_percent_num: Number.NaN }),
  ];

  it("says nothing about 24-hour figures while the first tickers load", () => {
    data.list = blank();
    data.tickerLoading = true;
    data.tickersRead = 0;
    open();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
    expect(screen.queryByText("24h")).toBeNull();
    expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeInTheDocument();
  });

  it("does not say there are none when no ticker could be read", () => {
    data.list = blank();
    data.tickersRead = 0;
    open();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
    expect(screen.queryByText("24h")).toBeNull();
  });

  it("says nothing about 24-hour figures when there are no markets to list, even with tickers read", () => {
    data.list = [];
    data.tickersRead = 2;
    open();
    expect(screen.queryByText(DAY_FIGURES.notYet)).toBeNull();
  });
});

it("names the exchange and network in the market list introduction", () => {
  open();
  expect(screen.getByText(`Browse pairs on ${BRAND.name}. You hold the keys to your wallet on ${CHAIN.name}.`)).toBeVisible();
});

it("offers a practice market even when the live list is empty", () => {
  open();
  expect(screen.getByRole("link", { name: "Try demo" })).toHaveAttribute("href", "/demo");
});

it("preserves a small last price on the way to the trading screen", () => {
  data.list = [market("a", "Unit/VQ", { last: "0.000000000001" })];
  open();
  expect(screen.getByText("0.000000000001")).toBeVisible();
});

describe("searching the public market list", () => {
  it("keeps a visible name and symbol instruction attached while typing and clearing", async () => {
    data.list = [market("a", "Unit/VQ", {})];
    open();
    const search = screen.getByRole("textbox", { name: MARKET_SWITCH.search });
    const instruction = screen.getByText(MARKET_SWITCH.search, { exact: true });
    expect(instruction).toBeVisible();
    expect((search as HTMLInputElement).labels?.[0]).toContainElement(instruction);
    expect(search).not.toHaveAttribute("placeholder");
    await userEvent.click(instruction);
    expect(search).toHaveFocus();
    await userEvent.type(search, "Unit");
    expect(search).toHaveAccessibleName(MARKET_SWITCH.search);
    expect(instruction).toBeVisible();
    await userEvent.clear(search);
    expect(instruction).toBeVisible();
    expect(search).toHaveFocus();
  });

  it("offers the same named search as the trading bar and matches names and symbols", async () => {
    data.list = [
      market("a", "Unit/VQ", {
        baseAsset: { ticker: "SEA", name: "Coastal Coin" },
        quoteAsset: { ticker: "VDL", name: "Venue Dollar" },
      }),
      market("b", "Other/USD", {}),
    ];
    open();
    const search = screen.getByRole("textbox", { name: MARKET_SWITCH.search });
    for (const query of ["  coASTal ", "venue dollar", " unit/vq ", "vq", " sea ", "VDL"]) {
      await userEvent.clear(search);
      await userEvent.type(search, query);
      expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeVisible();
      expect(screen.queryByRole("button", { name: "Other/USD" })).toBeNull();
    }
  });

  it("treats whitespace as no filter and distinguishes an unmatched search", async () => {
    data.list = [market("a", "Unit/VQ", {})];
    open();
    const search = screen.getByRole("textbox");
    await userEvent.type(search, "   ");
    expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeVisible();
    await userEvent.type(search, "absent");
    expect(screen.getByText(MARKET_SWITCH.noMatch)).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(MARKET_SWITCH.noMatch);
    expect(screen.queryByText(HOME.noMarkets)).toBeNull();
    await userEvent.clear(search);
    expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeVisible();
  });

  it("keeps a genuinely empty venue distinct from a search miss", async () => {
    open();
    await userEvent.type(screen.getByRole("textbox"), "Unit");
    expect(screen.getByText(HOME.noMarkets)).toBeVisible();
    expect(screen.queryByText(MARKET_SWITCH.noMatch)).toBeNull();
  });

  it("keeps the connection remedy when a search follows a failed read", async () => {
    data.failed = true;
    open();
    await userEvent.type(screen.getByRole("textbox"), "Unit");
    expect(screen.getByRole("alert")).toHaveTextContent(/check your connection and try again/i);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(MARKET_SWITCH.noMatch)).toBeNull();
    expect(screen.queryByText(HOME.noMarkets)).toBeNull();
  });
});

it("keeps a pair with a blank display name searchable and its actions named", async () => {
  data.list = [market("local:1-local:7", " ", {})];
  open();
  await userEvent.type(screen.getByRole("textbox"), "LOCAL:1");
  expect(screen.getByRole("button", { name: "local:1-local:7" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Add local:1-local:7 to favourites" })).toBeVisible();
});

it.each(["keyboard", "pointer"])("keeps searchable symbols in one named market action by %s", async method => {
  const pair = "LONGASSETNAME/LONGQUOTENAME";
  data.list = [market("a", "Other/VQ", {}), market("local:7-local:9", pair, {})];
  render(<MemoryRouter initialEntries={["/markets"]}>
    <Routes>
      <Route path="/markets" element={<Markets />} />
      <Route path="/trading/local:7-local:9" element={<p>Selected market</p>} />
    </Routes>
  </MemoryRouter>);
  await userEvent.type(screen.getByRole("textbox"), "name/longquote");
  expect(screen.queryByRole("button", { name: "Other/VQ" })).not.toBeInTheDocument();
  const star = screen.getByRole("button", { name: MARKET_SWITCH.addFavourite(pair) });
  const select = screen.getByRole("button", { name: pair });
  expect(select.textContent).toBe(pair);
  const base = within(select).getByText("LONGASSETNAME/");
  const quote = within(select).getByText("LONGQUOTENAME");
  if (method === "keyboard") {
    star.focus();
    await userEvent.keyboard(" ");
    await userEvent.tab();
    expect(select).toHaveFocus();
  } else {
    await userEvent.click(star);
  }
  expect(data.toggle).toHaveBeenCalledWith("local:7-local:9");
  expect(base).toBeVisible();
  expect(quote).toBeVisible();
  if (method === "keyboard") await userEvent.keyboard("{Enter}");
  else await userEvent.click(quote);
  expect(screen.getByText("Selected market")).toBeVisible();
  expect(data.toggle).toHaveBeenCalledTimes(1);
});

it.each(["/USD", "TOKEN/", "A/B/C"])("preserves the whole non-pair label %s", name => {
  data.list = [market("a", name, {})];
  open();
  const select = screen.getByRole("button", { name });
  expect(select.textContent).toBe(name);
  expect(select).toHaveTextContent(name);
});

it("keeps separate touch targets for favouriting and opening a pair", () => {
  data.list = [market("a", "Unit/VQ", {})];
  open();
  for (const name of ["Add Unit/VQ to favourites", "Unit/VQ"]) {
    expect(screen.getByRole("button", { name })).toHaveClass("min-h-[44px]", "min-w-[44px]");
  }
});

it.each([false, true])("links the available columns with their pair when daily data is %s", daily => {
  data.list = [market("a", "Unit/VQ", daily ? { volume: 123, price_change_percent_num: 2 } : {})];
  open();
  const table = within(screen.getByRole("table", { name: "Markets" }));
  const headers = daily ? ["Pair", "Last", "24h", "Volume"] : ["Pair", "Last"];
  expect(table.getAllByRole("columnheader").map(el => el.textContent)).toEqual(headers);
  const rows = table.getAllByRole("row");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toHaveClass("hover:bg-price-highlight");
  const cells = within(rows[1]).getAllByRole("cell");
  expect(cells.map(el => el.textContent)).toEqual(daily ? ["Unit/VQ", "0.5", "+2.00%", "123"] : ["Unit/VQ", "0.5"]);
});

it("keeps keyboard favourite changes separate from opening the selected market", async () => {
  data.list = [market("a", "Unit/VQ", {})];
  render(<MemoryRouter initialEntries={["/markets"]}>
    <Routes>
      <Route path="/markets" element={<Markets />} />
      <Route path="/trading/a" element={<p>Selected pair</p>} />
    </Routes>
  </MemoryRouter>);
  const star = screen.getByRole("button", { name: "Add Unit/VQ to favourites" });
  star.focus();
  await userEvent.keyboard(" ");
  expect(data.toggle).toHaveBeenCalledWith("a");
  expect(star).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Unit/VQ" })).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(screen.getByText("Selected pair")).toBeVisible();
  expect(data.toggle).toHaveBeenCalledTimes(1);
});

describe("Markets page read recovery", () => {
  it.each(["keyboard", "pointer"])("retries only the list by %s and keeps the filter and favourite", async method => {
    const user = userEvent.setup();
    data.loading = true;
    const view = open();
    const update = (loading: boolean, failed: boolean) => {
      data.loading = loading;
      data.failed = failed;
      view.rerender(<MemoryRouter><Markets /></MemoryRouter>);
    };
    const search = screen.getByRole("textbox", { name: MARKET_SWITCH.search });
    const retry = () => screen.queryByRole("button", { name: MARKET_SWITCH.retry });
    await user.type(search, "uni");
    expect(screen.getByRole("status", { name: SHELL.loading })).toBeVisible();
    expect(retry()).toBeNull();
    update(false, true);
    expect(screen.getByRole("alert")).toHaveTextContent(LIST_STATE.failed);
    expect(search).toHaveFocus();
    const action = screen.getByRole("button", { name: MARKET_SWITCH.retry });
    expect(action).toBeEnabled();
    expect(data.retry).not.toHaveBeenCalled();
    for (const attempt of [1, 2]) {
      if (method === "keyboard") {
        action.focus();
        await user.keyboard("{Enter}");
      } else await user.click(action);
      expect(data.retry).toHaveBeenCalledTimes(attempt);
      update(true, false);
      expect(screen.getByRole("status", { name: SHELL.loading })).toBeVisible();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText(MARKET_SWITCH.noMatch)).toBeNull();
      expect(screen.queryByText(HOME.noMarkets)).toBeNull();
      expect(retry()).toBe(action);
      expect(action).toHaveAttribute("aria-disabled", "true");
      expect(action).toHaveFocus();
      await user.keyboard("{Enter} ");
      await user.click(action);
      expect(data.retry).toHaveBeenCalledTimes(attempt);
      if (attempt === 1) {
        update(false, true);
        expect(screen.getByRole("alert")).toHaveTextContent(LIST_STATE.failed);
        expect(action).toHaveFocus();
        expect(action).not.toHaveAttribute("aria-disabled", "true");
      }
    }
    const demo = screen.getByRole("link", { name: DEMO.enter });
    if (method === "pointer") demo.focus();
    data.list = [market("a", "Unit/VQ", { last: null, isFavourite: true }), market("b", "Other/VQ", {})];
    update(false, false);
    expect(retry()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(method === "keyboard" ? search : demo).toHaveFocus();
    expect(search).toHaveValue("uni");
    expect(screen.getByRole("button", { name: MARKET_SWITCH.removeFavourite("Unit/VQ") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Unit/VQ" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Other/VQ" })).toBeNull();
    expect(screen.getByText(UNKNOWN_FIGURE)).toBeVisible();
    expect(data.toggle).not.toHaveBeenCalled();
    expect(data.retry).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])("announces an empty result after a successful retry, empty venue %s", async empty => {
    data.failed = true;
    const view = open();
    const search = screen.getByRole("textbox", { name: MARKET_SWITCH.search });
    await userEvent.type(search, "absent");
    await userEvent.click(screen.getByRole("button", { name: MARKET_SWITCH.retry }));
    expect(data.retry).toHaveBeenCalledOnce();
    data.failed = false;
    data.list = empty ? [] : [market("a", "Unit/VQ", {})];
    view.rerender(<MemoryRouter><Markets /></MemoryRouter>);
    expect(search).toHaveValue("absent");
    expect(search).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(empty ? HOME.noMarkets : MARKET_SWITCH.noMatch);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: MARKET_SWITCH.retry })).toBeNull();
  });
});

it("keeps the practice link and saved market readable without decorative pink", async () => {
  data.list = [market("a", "Unit/VQ", { isFavourite: true })];
  open();
  const star = screen.getByRole("button", { pressed: true });
  expect.soft(star).toHaveClass("text-muted", "hover:text-text");
  expect.soft(star.querySelector("svg")).not.toHaveClass("text-accent-2");
  expect.soft(screen.getByRole("button", { name: "Unit/VQ" })).toHaveClass("text-text", "underline");
  expect.soft(screen.getByRole("link", { name: DEMO.enter })).toHaveClass("text-text", "underline");
  await userEvent.click(star);
  expect(data.toggle).toHaveBeenCalledWith("a");
});
