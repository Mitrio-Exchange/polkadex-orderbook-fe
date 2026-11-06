import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { SetPriceHandoff } from "./SetPriceHandoff";
import { PRICE_DRAFT as T } from "@/copy/priceDraft";
import type { Market } from "@orderbook/core/utils/orderbookService";

const market = { baseAsset: { ticker: "BASE", decimal: 12 }, quoteAsset: { ticker: "QUOTE", decimal: 6 },
  orderTerms: { lot: "100000000000", tick: "10", minNotional: "5000000" } } as Market;
const change = (name: string, value: string) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
function open(source = { side: "buy" as "buy" | "sell", typed: "30" }) {
  const apply = vi.fn(), close = vi.fn();
  const ui = (current: Market | undefined) => <SetPriceHandoff market={current} source={source} replaces={false} onApply={apply} onClose={close} />;
  const view = render(ui(market)); return { apply, close, refresh: (current: Market | undefined) => view.rerender(ui(current)) };
}
it("explains each invalid field and removes an old preview when the price stops fitting", () => {
  const { apply } = open();
  const button = screen.getByRole("button", { name: T.apply });
  expect(button).toBeDisabled();
  change(T.price("BASE", "QUOTE"), "0.8");
  expect(button).toBeEnabled(); expect(screen.getByRole("region", { name: T.preview })).toBeInTheDocument();
  change(T.price("BASE", "QUOTE"), "0.80001");
  expect(screen.getByText(T.stepError)).toBeInTheDocument(); expect(button).toBeDisabled();
  expect(screen.queryByRole("region", { name: T.preview })).not.toBeInTheDocument();
  change(T.price("BASE", "QUOTE"), "bad"); expect(screen.getByText(T.priceError)).toBeInTheDocument();
  change(T.price("BASE", "QUOTE"), "0.8");
  change(T.buyAmount("QUOTE"), "0.0000001"); expect(screen.getByText(T.amountError)).toBeInTheDocument();
  change(T.buyAmount("QUOTE"), "5"); expect(screen.getByText(T.smallError("5.04", "QUOTE"))).toBeInTheDocument();
  fireEvent.click(button); expect(apply).not.toHaveBeenCalled();
  change(T.buyAmount("QUOTE"), "5.04"); fireEvent.click(button);
  expect(apply).toHaveBeenCalledWith({ side: "Bid", amount: "6.3", price: "0.8", type: "LIMIT" });
});
it("rechecks changed market terms and keeps missing terms unknown", () => {
  const { refresh } = open(); change(T.price("BASE", "QUOTE"), "0.8");
  expect(screen.getByRole("button", { name: T.apply })).toBeEnabled();
  refresh({ ...market, orderTerms: { ...market.orderTerms!, tick: "30" } });
  expect(screen.getByText(T.stepError)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: T.apply })).toBeDisabled();
  refresh({ ...market, orderTerms: undefined });
  expect(screen.getByText(T.detailsError)).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: T.preview })).not.toBeInTheDocument();
  refresh(market); expect(screen.getByRole("button", { name: T.apply })).toBeEnabled();
});
it("shows normalized locale amounts in the review and never modifies the Simple source", () => {
  const source = { side: "sell" as const, typed: "12,35" };
  const { apply } = open(source); change(T.price("BASE", "QUOTE"), "0,8");
  const preview = within(screen.getByRole("region", { name: T.preview }));
  expect(preview.getByText("12.3 BASE")).toBeInTheDocument();
  expect(preview.getByText("9.84 QUOTE")).toBeInTheDocument();
  change(T.sellAmount("BASE"), "20,1"); fireEvent.click(screen.getByRole("button", { name: T.apply }));
  expect(apply).toHaveBeenCalledWith({ side: "Ask", amount: "20.1", price: "0.8", type: "LIMIT" });
  expect(source).toEqual({ side: "sell", typed: "12,35" });
});
it("supports keyboard dismissal without applying a draft", async () => {
  const { close, apply } = open();
  expect(screen.getByRole("textbox", { name: T.price("BASE", "QUOTE") })).toHaveFocus();
  await userEvent.keyboard("{Escape}"); expect(close).toHaveBeenCalledOnce(); expect(apply).not.toHaveBeenCalled();
});
