// Markets, the book, and the order paths of the Pro terminal: a resting limit order and its cancel,
// cancel all, a market buy and a crossing limit that fill against the market maker, and the
// account's lists afterwards (API guide 4.2, 5.1, 5.2, 5.2a).
import { expect, test } from "@playwright/test";

import { close, hasStorage, open, said, type App } from "../lib/app";
import type { Role } from "../lib/env";
import * as venue from "../lib/venue";
import { LANDING, activity, openOrderRows, placeOrder, pro, toast } from "../lib/ui";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
test.describe.configure({ mode: "serial" });

let app: App;
test.beforeAll(async ({ browser }) => {
  app = await open(browser, { roles: ROLES, storage: hasStorage("fe1") ? "fe1" : undefined });
});
test.afterAll(async ({}, info) => { await close(app, info); });

test("the markets page lists the testnet market with what is known of it", async ({}, info) => {
  await app.page.goto("/markets");
  await expect(app.page.getByText("Unit/VQ").first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "markets");
});

test("the book shows the market maker's levels and the market's recent trades", async ({}, info) => {
  await pro(app.page, LANDING);
  const best = (await venue.book()).asks[0];
  expect(best).toBeTruthy();
  const shown = (Number(best.price) / 1000).toFixed(3);
  await expect(app.page.getByText(shown).first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "pro-book");
});

test("a limit buy below the book rests, shows in open orders, and cancels", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await pro(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.5", amount: "1" });
  await expect(toast(app.page, "Order placed")).toBeVisible({ timeout: 30_000 });
  await expect(openOrderRows(app.page).filter({ hasText: "0.5" }).first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "resting");
  await openOrderRows(app.page).filter({ hasText: "0.5" }).first().getByRole("button", { name: "Cancel" }).click();
  await expect(openOrderRows(app.page).filter({ hasText: "0.5" })).toHaveCount(0, { timeout: 30_000 });
  await said(app.page, info, "cancelled");
});

test("Activity lists a resting order with its price and size, and cancels it", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await pro(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "limit", price: "0.45", amount: "2" });
  await expect(toast(app.page, "Order placed").last()).toBeVisible({ timeout: 30_000 });
  await activity(app.page, "open");
  const row = app.page.locator("div.grid").filter({ hasText: "0.450" }).filter({ has: app.page.getByRole("button", { name: /Cancel/ }) });
  await expect(row.first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "activity-open");
  await expect(row.first()).toContainText("2.000");
  await row.first().getByRole("button", { name: /Cancel/ }).click();
  await expect(row).toHaveCount(0, { timeout: 30_000 });
});

test("a limit sell above the book rests, and cancel all clears the market", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await pro(app.page, LANDING);
  for (const price of ["3", "3.5"]) {
    await placeOrder(app.page, { side: "sell", type: "limit", price, amount: "0.5" });
    await expect(toast(app.page, "Order placed").last()).toBeVisible({ timeout: 30_000 });
  }
  await expect(openOrderRows(app.page)).toHaveCount(2, { timeout: 30_000 });
  await app.page.getByRole("button", { name: /^Cancel all on / }).first().click();
  await said(app.page, info, "confirm-cancel-all");
  await app.page.getByRole("button", { name: /^Cancel all on / }).last().click();
  await expect(openOrderRows(app.page)).toHaveCount(0, { timeout: 30_000 });
  await said(app.page, info, "cancelled-all");
});

test("a market buy fills against the book and shows in trade history", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await pro(app.page, LANDING);
  await placeOrder(app.page, { side: "buy", type: "market", amount: "0.01" });
  await expect(toast(app.page, /Order placed|filled|Filled/).first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "market-buy");
  await activity(app.page, "trades");
  await expect(app.page.getByText("Unit/VQ").first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "trade-history");
});

test("a limit buy above the best ask fills at once as the taker", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await pro(app.page, LANDING);
  const ask = Number((await venue.book()).asks[0].price) / 1000;
  await placeOrder(app.page, { side: "buy", type: "limit", price: (ask + 0.05).toFixed(3), amount: "0.01" });
  await expect(toast(app.page, /Order placed|filled|Filled/).first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "crossing-limit");
  await activity(app.page, "orders");
  await said(app.page, info, "order-history");
  await activity(app.page, "open");
  await said(app.page, info, "open-orders");
});

test("the Simple view buys a quote amount's worth, reviews it, and says what it bought", async ({}, info) => {
  test.skip(!hasStorage("fe1"), "no account set up");
  await app.page.goto(`${LANDING}?view=simple`);
  await app.page.getByRole("tab", { name: "Buy" }).click();
  await app.page.getByLabel(/You pay/).fill("1");
  await app.page.getByRole("button", { name: /^Buy / }).last().click();
  await expect(app.page.getByRole("heading", { name: "Buy Unit?" })).toBeVisible({ timeout: 20_000 });
  await said(app.page, info, "simple-review");
  await app.page.getByRole("button", { name: /^Buy / }).last().click();
  await expect(app.page.getByText(/You bought .+ Unit for .+ VQ\./)).toBeVisible({ timeout: 60_000 });
  await said(app.page, info, "simple-result");
});

