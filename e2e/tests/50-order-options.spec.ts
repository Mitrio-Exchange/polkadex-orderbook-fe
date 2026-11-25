// The Advanced form's order options against the testnet, with the scripted account, whose key this
// browser holds: each request carries what was chosen (api.md section 5.1), the venue answers as
// it says, and an order with an expiry rests carrying it. The testnet keeps an expired order on
// the book until the venue's order expiry change is deployed, so the expiry itself is not awaited.
import { expect, test, type Page } from "@playwright/test";

import { close, open, said, type App } from "../lib/app";
import { pairOf } from "../lib/chain";
import { ACCOUNTS, ENV, type Role } from "../lib/env";
import * as venue from "../lib/venue";
import { holdTradingKey } from "../lib/wallet";
import { LANDING, advanced, connect, openOrderRows, pickTradingAccount, placeOrder, toast, type Order } from "../lib/ui";
import { ADVANCED_ORDER, ORDER_OPTIONS } from "../lib/words";

const ROLES: Role[] = ["direct", "sponsored", "scripted", "spare"];
type Sent = { order_type: { type: string; tif?: string; post_only?: boolean }; expires_at_ms: number | null };

// Not serial: each test places and clears its own order, so one failure does not hide the rest.
// What an earlier run left resting is cancelled first, so each test reads only its own order.
let app: App;
test.beforeAll(async ({ browser }) => {
  app = await open(browser, { roles: ROLES });
  await holdTradingKey(app.context, `${ACCOUNTS.scripted}//trade`, new URL(ENV.baseUrl).origin);
  await app.page.goto(LANDING);
  await connect(app.page, "e2e Fe3");
  await pickTradingAccount(app.page);
  await advanced(app.page, LANDING);
  const cancelAll = app.page.getByRole("button", { name: /^Cancel all on / });
  await app.page.waitForTimeout(5000);
  if (await cancelAll.count()) {
    await cancelAll.first().click();
    await cancelAll.last().click();
    await expect(openOrderRows(app.page)).toHaveCount(0, { timeout: 30_000 });
  }
});
test.afterAll(async ({}, info) => { if (app) await close(app, info); });

// Places the order and returns the body of the POST /v1/orders it sent.
const send = async (page: Page, o: Order): Promise<Sent> => {
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/v1/orders"), { timeout: 30_000 }),
    placeOrder(page, o),
  ]);
  return request.postDataJSON() as Sent;
};
const restingAt = (page: Page, price: string) => openOrderRows(page).filter({ hasText: price });
const bestAsk = async () => Number((await venue.book()).asks[0].price) / 1000;

test("a post only order below the book rests, sent post-only and good until cancelled", async ({}, info) => {
  await advanced(app.page, LANDING);
  const sent = await send(app.page, { side: "buy", type: "limit", price: "0.31", amount: "1", options: { postOnly: true } });
  expect(sent.order_type).toMatchObject({ type: "limit", tif: "gtc", post_only: true });
  expect(sent.expires_at_ms).toBeNull();
  await expect(toast(app.page, ORDER_OPTIONS.result.resting).last()).toBeVisible({ timeout: 30_000 });
  await expect(restingAt(app.page, "0.310").first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "post-only-resting");
  await restingAt(app.page, "0.310").first().getByRole("button", { name: "Cancel" }).click();
  await expect(restingAt(app.page, "0.310")).toHaveCount(0, { timeout: 30_000 });
});

test("a post only order that would trade at once is refused in words, and nothing rests", async ({}, info) => {
  await advanced(app.page, LANDING);
  const price = (await bestAsk() + 0.05).toFixed(3);
  const sent = await send(app.page, { side: "buy", type: "limit", price, amount: "0.01", options: { postOnly: true } });
  expect(sent.order_type).toMatchObject({ tif: "gtc", post_only: true });
  // The deck's words for the core's PostOnlyWouldCross (src/copy/advancedOrder.ts), never the venue's.
  await expect(toast(app.page, ADVANCED_ORDER.refused.PostOnlyWouldCross).last()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "post-only-refused");
  await expect(restingAt(app.page, price)).toHaveCount(0);
});

test("an immediate-or-cancel order that finds nothing is said to be cancelled, and nothing rests", async ({}, info) => {
  await advanced(app.page, LANDING);
  const sent = await send(app.page, { side: "buy", type: "limit", price: "0.3", amount: "1", options: { tif: "ioc" } });
  expect(sent.order_type).toMatchObject({ tif: "ioc", post_only: false });
  expect(sent.expires_at_ms).toBeNull();
  await expect(toast(app.page, ORDER_OPTIONS.result.none).last()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "ioc-none");
  await expect(restingAt(app.page, "0.300")).toHaveCount(0);
});

test("a fill-or-kill order larger than the book at its price trades nothing", async ({}, info) => {
  await advanced(app.page, LANDING);
  const ask = (await venue.book()).asks[0];
  const price = (Number(ask.price) / 1000).toFixed(3);
  const amount = ((Number(ask.lots) + 50_000) / 1000).toFixed(3);
  const sent = await send(app.page, { side: "buy", type: "limit", price, amount, options: { tif: "fok" } });
  expect(sent.order_type).toMatchObject({ tif: "fok" });
  // The deck's words for the core's FillOrKillUnfillable (src/copy/advancedOrder.ts).
  await expect(toast(app.page, ADVANCED_ORDER.refused.FillOrKillUnfillable).last()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "fok-refused");
});

test("an order with an expiry rests, and the venue holds it with that expiry", async ({}, info) => {
  await advanced(app.page, LANDING);
  const t0 = Date.now();
  const sent = await send(app.page, { side: "buy", type: "limit", price: "0.32", amount: "1", options: { tif: "gtc", postOnly: false, expiry: "1h" } });
  const t1 = Date.now();
  expect(sent.expires_at_ms).toBeGreaterThanOrEqual(t0 + 3_600_000 - 1000);
  expect(sent.expires_at_ms).toBeLessThanOrEqual(t1 + 3_600_000 + 1000);
  await expect(toast(app.page, ORDER_OPTIONS.result.resting).last()).toBeVisible({ timeout: 30_000 });
  await expect(restingAt(app.page, "0.320").first()).toBeVisible({ timeout: 30_000 });
  await said(app.page, info, "expiry-resting");
  const { token } = await venue.openSession(pairOf(`${ACCOUNTS.scripted}//trade`));
  const held = (await venue.orders(token)).orders.find((o) => o.price === "320");
  info.annotations.push({ type: "venue holds", description: JSON.stringify(held ?? null) });
  expect(held?.expires_at_ms).toBe(sent.expires_at_ms);
  await restingAt(app.page, "0.320").first().getByRole("button", { name: "Cancel" }).click();
  await expect(restingAt(app.page, "0.320")).toHaveCount(0, { timeout: 30_000 });
});
