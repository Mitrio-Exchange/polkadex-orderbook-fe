import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Swap } from "./Swap";
import { BUY_COINS as T } from "@/copy/buyCoins";
import { WALLET } from "@/lib/routes/wallet";
import { AppRouter } from "@/providers/AppRouter";
import { parseMarkets } from "@/venue/wire";
import { toMarket } from "@orderbook/core/utils/orderbookService/venue/mapping";
import type { Market } from "@orderbook/core/utils/orderbookService/types";

const state = vi.hoisted(() => ({ list: [] as Market[], loading: false, isError: false }));
vi.mock("@orderbook/core/hooks", () => ({ useMarkets: () => state }));
// _shared imports these for ConnectGate. This public page must not need a wallet.
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => { throw new Error("wallet access"); } }));
vi.mock("@orderbook/core/providers/public/settings", () => ({ useSettingsProvider: () => { throw new Error("wallet access"); } }));

// Backend docs/engine/api.md section 8, also used by the existing wire tests.
const wire = parseMarkets({ seq: 12, markets: [{ id: "native_local:7", base: "native", quote: "local:7",
  tick: "1", lot: "1000000000", min_notional: "1", maker_fee_bps: 10, taker_fee_bps: 20, enabled: true }] }, "markets").markets[0];
const base = { id: "native", ticker: "UNIT", name: "Unit", decimal: 12 };
const quote = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
const market = toMarket(wire, base, quote).market;
const other = toMarket({ ...wire, id: "local:8_local:7", base: "local:8" },
  { id: "local:8", ticker: "ALT", name: "Other coin", decimal: 8 }, quote).market;

function Destination() {
  const location = useLocation();
  const { id } = useParams();
  return <output aria-label="destination">{id}{location.search}</output>;
}
function Content() {
  return <Routes><Route path="/swap" element={<Swap />} />
    <Route path="/trading/:id" element={<Destination />} /></Routes>;
}
const open = () => render(<MemoryRouter initialEntries={["/swap"]}><Content /></MemoryRouter>);
beforeEach(() => { state.list = [market, other]; state.loading = false; state.isError = false; });
afterEach(() => { history.replaceState(null, "", "/"); });

describe("the old swap URL now starts a real buy", () => {
  it("shows listed coins, the next step and a separate funding route without a wallet", () => {
    open();
    expect(market.id).toBe("native-local:7");
    expect(screen.getByRole("heading", { name: T.title })).toBeVisible();
    expect(screen.getByText(T.next)).toBeVisible();
    expect(screen.getByText(T.confirm)).toBeVisible();
    expect(screen.getByText(T.network)).toBeVisible();
    expect(screen.getByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).toHaveAttribute("href", "/trading/native-local%3A7?view=simple");
    expect(screen.getByRole("link", { name: T.add })).toHaveAttribute("href", WALLET.deposit);
    // The only input is a search. Estimates and amounts belong to the real trade form.
    expect(screen.getAllByRole("textbox")).toEqual([screen.getByRole("textbox", { name: T.search })]);
  });
  it("opens the selected exact market rather than the first market or a fixed ticker", () => {
    open();
    fireEvent.click(screen.getByRole("link", { name: `${T.buy("ALT")} ${T.spend("VQ")}` }));
    expect(screen.getByLabelText("destination")).toHaveTextContent("local:8-local:7?view=simple");
  });
  it("searches both coins, trims spaces and recovers from no matches", () => {
    open();
    const input = screen.getByRole("textbox", { name: T.search });
    fireEvent.change(input, { target: { value: " alt " } });
    expect(screen.getByRole("link", { name: `${T.buy("ALT")} ${T.spend("VQ")}` })).toBeVisible();
    expect(screen.queryByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: " vq " } });
    expect(screen.getByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).toBeVisible();
    fireEvent.change(input, { target: { value: "missing" } });
    expect(screen.getByRole("status")).toHaveTextContent(T.noMatch);
    fireEvent.click(screen.getByRole("button", { name: T.clear }));
    expect(input).toHaveValue("");
    expect(screen.getByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).toBeVisible();
  });
  it("shows loading, then known empty, then ready, then failed without stale choices", () => {
    state.loading = true; state.list = [];
    const view = open();
    const redraw = () => view.rerender(<MemoryRouter><Content /></MemoryRouter>);
    expect(screen.getByRole("status")).toHaveTextContent(T.loading);
    state.loading = false; redraw();
    expect(screen.getByRole("status")).toHaveTextContent(T.empty);
    state.list = [market]; redraw();
    expect(screen.getByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).toBeVisible();
    state.isError = true; redraw();
    expect(screen.getByRole("alert")).toHaveTextContent(T.failed);
    expect(screen.queryByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` })).not.toBeInTheDocument();
    expect(screen.queryByText(T.empty)).not.toBeInTheDocument();
    state.list = []; redraw();
    expect(screen.getByRole("alert")).toHaveTextContent(T.failed);
    expect(screen.getByRole("link", { name: T.add })).toBeVisible();
  });
  it("keeps the buy link and its Simple hint inside the IPFS hash on reload", () => {
    history.replaceState(null, "", "/app/#/swap");
    const first = render(<AppRouter mode="ipfs"><Content /></AppRouter>);
    fireEvent.click(screen.getByRole("link", { name: `${T.buy("UNIT")} ${T.spend("VQ")}` }));
    expect(location.pathname).toBe("/app/");
    expect(location.hash).toBe("#/trading/native-local%3A7?view=simple");
    expect(screen.getByLabelText("destination")).toHaveTextContent("native-local:7?view=simple");
    first.unmount();
    render(<AppRouter mode="ipfs"><Content /></AppRouter>);
    expect(screen.getByLabelText("destination")).toHaveTextContent("native-local:7?view=simple");
  });
});

it("offers clear funding and market links and visible keyboard focus on the buy route", () => {
  open();
  for (const name of [T.add, T.browse]) {
    expect.soft(screen.getByRole("link", { name })).toHaveClass("text-text", "underline", "min-h-[44px]");
  }
  expect.soft(screen.getByRole("link", { name: T.buy("UNIT") + " " + T.spend("VQ") })).toHaveClass("trade-focus");
});
